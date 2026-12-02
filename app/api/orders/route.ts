import { randomBytes } from "node:crypto";
import { getAppName, getRazorpayConfig, isRazorpayConfigured } from "@/lib/env";
import { dbConnect } from "@/lib/db";
import { AppError, clientIp, handleRouteError, jsonOk, readJson } from "@/lib/http";
import { Order } from "@/lib/models/Order";
import { Upload } from "@/lib/models/Upload";
import { parsePageList } from "@/lib/pages";
import { calculatePaperRequired, calculatePrice } from "@/lib/pricing";
import { releaseReservation, reservePrinter } from "@/lib/printers";
import { rateLimit } from "@/lib/rate-limit";
import { createRazorpayOrder } from "@/lib/razorpay";
import { getSessionId } from "@/lib/session";
import { createOrderSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function buildOrderId(): string {
  return `AP${randomBytes(5).toString("hex").toUpperCase()}`;
}

export async function POST(request: Request) {
  let reservedPrinterId: unknown = null;
  let reservedPages = 0;
  let uploadId: unknown = null;

  try {
    const limit = rateLimit(`create-order:${clientIp(request)}`, 15, 10 * 60 * 1000);
    if (!limit.allowed) {
      throw new AppError("Bahut zyada orders. Thodi der baad try karo.", 429, "RATE_LIMITED");
    }

    const mockMode = !isRazorpayConfigured();

    const sessionId = await getSessionId();
    if (!sessionId) {
      throw new AppError("Session expire ho gaya. Page refresh karke dobara try karo.", 401, "NO_SESSION");
    }

    const payload = createOrderSchema.parse(await readJson(request));
    await dbConnect();

    const upload = await Upload.findOneAndUpdate(
      {
        _id: payload.uploadId,
        sessionId,
        used: false,
        expiresAt: { $gt: new Date() },
      },
      { $set: { used: true } },
      { new: true },
    ).lean();

    if (!upload) {
      throw new AppError("File expire ho gayi ya already use ho gayi. Naya file upload karo.", 404, "UPLOAD_NOT_FOUND");
    }
    uploadId = upload._id;

    let pageList: number[];
    if (payload.pagesMode === "all") {
      pageList = Array.from({ length: upload.totalPages }, (_, index) => index + 1);
    } else {
      const parsed = parsePageList(payload.pageRange, upload.totalPages);
      if (!parsed.ok) {
        throw new AppError("Page range sahi nahi hai. Jaise: 1-3, 5", 400, "INVALID_PAGE_RANGE");
      }
      pageList = parsed.pages;
    }

    const pagesToPrint = pageList.length;
    const paperRequired = calculatePaperRequired(pagesToPrint, payload.copies, payload.duplex);
    const printer = await reservePrinter(payload.paperSize, payload.color, paperRequired, payload.duplex);

    if (!printer) {
      throw new AppError("Yeh option abhi available nahi hai.", 409, "UNAVAILABLE");
    }

    reservedPrinterId = printer._id;
    reservedPages = paperRequired;

    const price = calculatePrice({
      pagesToPrint,
      copies: payload.copies,
      duplex: payload.duplex,
      color: payload.color,
      rateBW: printer.rateBW,
      rateColor: printer.rateColor,
      rateDuplexExtra: printer.rateDuplexExtra,
    });

    if (price.amountPaise < 100) {
      throw new AppError("Minimum ₹1 ka payment hota hai. Thodi copies badhao.", 400, "AMOUNT_TOO_LOW");
    }

    const orderId = buildOrderId();
    let razorpayOrder: { id: string } | null = null;

    if (!mockMode) {
      razorpayOrder = await createRazorpayOrder({
        amountPaise: price.amountPaise,
        receipt: orderId,
        notes: {
          orderId,
          pages: String(pagesToPrint),
          copies: String(payload.copies),
        },
      });
    }

    const order = await Order.create({
      orderId,
      sessionId,
      uploadId: upload._id,
      cloudinaryPublicId: upload.cloudinaryPublicId,
      cloudinaryResourceType: upload.cloudinaryResourceType,
      fileFormat: upload.fileFormat,
      fileName: upload.fileName,
      totalPages: upload.totalPages,
      pagesToPrint,
      pageList,
      paperSize: payload.paperSize,
      color: payload.color,
      copies: payload.copies,
      duplex: payload.duplex,
      printerId: printer._id,
      printerSystemName: printer.systemName,
      paperRequired: price.paperRequired,
      ratePerPagePaise: price.ratePerPagePaise,
      amountPaise: price.amountPaise,
      amount: price.amount,
      paymentStatus: "pending",
      printStatus: "queued",
      fileDeleted: false,
      reservationReleased: false,
      ...(razorpayOrder?.id ? { razorpayOrderId: razorpayOrder.id } : {}),
      expiresAt: null,
    });

    reservedPrinterId = null;
    reservedPages = 0;

    const description = `${pagesToPrint} page · ${payload.paperSize} · ${payload.color ? "Color" : "B&W"}`;

    return jsonOk(
      {
        order: {
          orderId: order.orderId,
          amount: order.amount,
          amountPaise: order.amountPaise,
          pagesToPrint: order.pagesToPrint,
          paperSize: order.paperSize,
          color: order.color,
          copies: order.copies,
          duplex: order.duplex,
        },
        checkout: mockMode
          ? {
              mode: "mock" as const,
              key: "",
              orderId: "",
              amount: price.amountPaise,
              currency: "INR",
              name: getAppName(),
              description,
              prefill: {},
              themeColor: "#16A34A",
            }
          : {
              mode: "razorpay" as const,
              key: getRazorpayConfig().keyId,
              orderId: razorpayOrder!.id,
              amount: price.amountPaise,
              currency: "INR",
              name: getAppName(),
              description,
              prefill: {},
              themeColor: "#16A34A",
            },
      },
      201,
    );
  } catch (error) {
    if (reservedPrinterId && reservedPages > 0) {
      await releaseReservation(reservedPrinterId, reservedPages);
    }
    if (uploadId) {
      await Upload.updateOne({ _id: uploadId }, { $set: { used: false } }).catch(() => undefined);
    }
    return handleRouteError(error);
  }
}
