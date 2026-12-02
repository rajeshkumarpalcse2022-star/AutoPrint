import { requireAdmin } from "@/lib/admin-auth";
import { getRazorpayConfig, isRazorpayConfigured } from "@/lib/env";
import { dbConnect } from "@/lib/db";
import { AppError, handleRouteError, jsonOk } from "@/lib/http";
import { Order } from "@/lib/models/Order";
import { getAutoDeleteHours } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  try {
    await requireAdmin();

    if (!isRazorpayConfigured()) {
      throw new AppError(
        "Razorpay keys nahi hain. Abhi sirf refund flag lag sakta hai.",
        503,
        "PAYMENT_NOT_CONFIGURED",
      );
    }

    const { id } = await context.params;
    await dbConnect();
    const order = await Order.findOne({ _id: id });
    if (!order) throw new AppError("Order nahi mila.", 404, "ORDER_NOT_FOUND");

    if (order.paymentStatus !== "paid") {
      throw new AppError("Sirf paid orders ka refund ho sakta hai.", 409, "NOT_PAID");
    }

    const config = getRazorpayConfig();
    const auth = Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64");
    const paymentId = order.razorpayPaymentId;
    if (!paymentId || paymentId.startsWith("mock_")) {
      throw new AppError("Is order ka real Razorpay payment nahi mila.", 409, "NO_RAZORPAY_PAYMENT");
    }

    const response = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}/refund`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ speed: "optimum" }),
      cache: "no-store",
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      console.error("[autoprint] refund failed:", response.status, text.slice(0, 300));
      throw new AppError("Razorpay refund fail hua. Flag se manually track karo.", 502, "REFUND_FAILED");
    }

    const refund = (await response.json().catch(() => ({}))) as { id?: string };

    order.refundFlagged = true;
    order.failureReason = order.failureReason ?? `Refund requested: ${refund.id ?? "ok"}`;
    if (order.printStatus !== "done") {
      const autoDeleteHours = await getAutoDeleteHours();
      order.completedAt = order.completedAt ?? new Date();
      order.expiresAt =
        order.expiresAt ?? new Date(Date.now() + autoDeleteHours * 60 * 60 * 1000);
    }
    await order.save();

    return jsonOk({
      refunded: true,
      refundId: refund.id ?? null,
      order: {
        id: String(order._id),
        orderId: order.orderId,
        refundFlagged: order.refundFlagged,
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
