import { dbConnect } from "@/lib/db";
import { getAutoDeleteHours } from "@/lib/settings";
import { Order } from "@/lib/models/Order";
import { releaseOrderReservation, reservePrinter } from "@/lib/printers";
import {
  verifyRazorpayWebhook,
  type RazorpayWebhookPayload,
} from "@/lib/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature");

    if (!verifyRazorpayWebhook(rawBody, signature)) {
      return Response.json({ ok: false, error: "Invalid signature" }, { status: 400 });
    }

    let payload: RazorpayWebhookPayload;
    try {
      payload = JSON.parse(rawBody) as RazorpayWebhookPayload;
    } catch {
      return Response.json({ ok: false, error: "Invalid payload" }, { status: 400 });
    }

    const event = payload.event ?? "";
    const payment = payload.payload?.payment?.entity;
    const orderEntity = payload.payload?.order?.entity;
    const razorpayOrderId = payment?.order_id ?? orderEntity?.id;

    if (!razorpayOrderId) {
      return Response.json({ ok: true, ignored: true });
    }

    await dbConnect();
    const order = await Order.findOne({ razorpayOrderId });

    if (!order) {
      return Response.json({ ok: true, ignored: true });
    }

    if (event === "payment.failed") {
      if (order.paymentStatus !== "paid") {
        order.lastPaymentError = payment?.error_description?.slice(0, 300) ?? "Payment failed";
        await order.save();
      }
      return Response.json({ ok: true });
    }

    if (event !== "payment.captured" && event !== "order.paid") {
      return Response.json({ ok: true, ignored: true });
    }

    if (order.paymentStatus === "paid") {
      return Response.json({ ok: true, alreadyProcessed: true });
    }

    const autoDeleteHours = await getAutoDeleteHours();
    const paidAt = new Date();
    const paidAmount = Number(payment?.amount ?? orderEntity?.amount ?? 0);
    const paidCurrency = payment?.currency ?? orderEntity?.currency ?? "INR";

    if (paidAmount !== order.amountPaise || paidCurrency !== "INR") {
      order.paymentStatus = "failed";
      order.printStatus = "failed";
      order.lastPaymentError = "Payment amount mismatch";
      order.refundFlagged = true;
      order.failureReason = "Payment amount mismatch - refund check karo";
      order.completedAt = paidAt;
      order.expiresAt = new Date(paidAt.getTime() + autoDeleteHours * 60 * 60 * 1000);
      await releaseOrderReservation(order._id, order.printerId, order.paperRequired);
      order.reservationReleased = true;
      await order.save();
      return Response.json({ ok: true, flagged: true });
    }

    const freshState = await Order.findById(order._id)
      .select("paymentStatus reservationReleased")
      .lean();
    if (freshState?.paymentStatus === "paid") {
      return Response.json({ ok: true, alreadyProcessed: true });
    }
    order.reservationReleased = freshState?.reservationReleased ?? order.reservationReleased;

    if (order.reservationReleased) {
      const printer = await reservePrinter(
        order.paperSize as "A4" | "A3",
        order.color,
        order.paperRequired,
      );

      if (!printer) {
        order.paymentStatus = "paid";
        order.printStatus = "failed";
        order.paidAt = paidAt;
        order.razorpayPaymentId = payment?.id ?? null;
        order.refundFlagged = true;
        order.failureReason = "Late payment ke baad printer/paper available nahi tha. Refund karo.";
        order.completedAt = paidAt;
        order.expiresAt = new Date(paidAt.getTime() + autoDeleteHours * 60 * 60 * 1000);
        await order.save();
        return Response.json({ ok: true, flagged: true });
      }

      order.printerId = printer._id as typeof order.printerId;
      order.printerSystemName = printer.systemName;
      order.reservationReleased = false;
    }

    order.paymentStatus = "paid";
    order.printStatus = "queued";
    order.paidAt = paidAt;
    order.razorpayPaymentId = payment?.id ?? null;
    order.lastPaymentError = null;
    order.failureReason = null;
    order.expiresAt = new Date(paidAt.getTime() + autoDeleteHours * 60 * 60 * 1000);
    await order.save();

    return Response.json({ ok: true });
  } catch (error) {
    console.error(
      "[autoprint] Webhook error:",
      error instanceof Error ? error.message : "unknown error",
    );
    return Response.json({ ok: false }, { status: 500 });
  }
}
