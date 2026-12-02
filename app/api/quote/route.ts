import { dbConnect } from "@/lib/db";
import { AppError, clientIp, handleRouteError, jsonOk, readJson } from "@/lib/http";
import { Upload } from "@/lib/models/Upload";
import { parsePageList } from "@/lib/pages";
import { calculatePaperRequired, calculatePrice } from "@/lib/pricing";
import { findBestPrinter } from "@/lib/printers";
import { rateLimit } from "@/lib/rate-limit";
import { getSessionId } from "@/lib/session";
import { quoteSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const limit = rateLimit(`quote:${clientIp(request)}`, 120, 10 * 60 * 1000);
    if (!limit.allowed) {
      throw new AppError("Bahut zyada requests. Thodi der baad try karo.", 429, "RATE_LIMITED");
    }

    const sessionId = await getSessionId();
    if (!sessionId) {
      throw new AppError("Session expire ho gaya. Page refresh karke dobara try karo.", 401, "NO_SESSION");
    }

    const payload = quoteSchema.parse(await readJson(request));
    await dbConnect();

    const upload = await Upload.findOne({
      _id: payload.uploadId,
      sessionId,
      expiresAt: { $gt: new Date() },
    }).lean();

    if (!upload) {
      throw new AppError("File expire ho gayi. Naya file upload karo.", 404, "UPLOAD_NOT_FOUND");
    }

    let pageList: number[];
    if (payload.pagesMode === "all") {
      pageList = Array.from({ length: upload.totalPages }, (_, index) => index + 1);
    } else {
      const parsed = parsePageList(payload.pageRange, upload.totalPages);
      if (!parsed.ok) {
        const message =
          parsed.reason === "out_of_range"
            ? `Page number 1 se ${upload.totalPages} ke beech hona chahiye.`
            : "Page range sahi nahi hai. Jaise: 1-3, 5";
        throw new AppError(message, 400, "INVALID_PAGE_RANGE");
      }
      pageList = parsed.pages;
    }

    const pagesToPrint = pageList.length;
    const paperRequired = calculatePaperRequired(pagesToPrint, payload.copies, payload.duplex);
    const printer = await findBestPrinter(payload.paperSize, payload.color, paperRequired, payload.duplex);

    if (!printer) {
      throw new AppError("Yeh option abhi available nahi hai.", 409, "UNAVAILABLE");
    }

    const price = calculatePrice({
      pagesToPrint,
      copies: payload.copies,
      duplex: payload.duplex,
      color: payload.color,
      rateBW: printer.rateBW,
      rateColor: printer.rateColor,
      rateDuplexExtra: printer.rateDuplexExtra,
    });

    return jsonOk({
      quote: {
        pagesToPrint,
        pageList,
        paperRequired: price.paperRequired,
        ratePerPagePaise: price.ratePerPagePaise,
        amountPaise: price.amountPaise,
        amount: price.amount,
        minPayable: price.amountPaise >= 100,
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
