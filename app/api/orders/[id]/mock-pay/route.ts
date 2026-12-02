import { isRazorpayConfigured } from "@/lib/env";
import { dbConnect } from "@/lib/db";
import { AppError, clientIp, handleRouteError, jsonOk } from "@/lib/http";
import { Order } from "@/lib/models/Order";
import { getAutoDeleteHours } from "@/lib/settings";
import { rateLimit } from "@/lib/rate-limit";
import { getSessionId } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    if (isRazorpayConfigured()) {
      throw new AppError("Real payment mode on hai. Mock pay available nahi hai.", 403, "MOCK_DISABLED");
    }

    const limit = rateLimit(`mock-pay:${clientIp(request)}`, 30, 10 * 60 * 1000);
    if (!limit.allowed) {
      throw new AppError("Bahut zyada attempts. Thodi der baad try karo.", 429, "RATE_LIMITED");
    }

    const { id } = await context.params;
    if (!/^AP[A-Z0-9]{8,16}$/.test(id)) {
      throw new AppError("Order nahi mila.", 404, "ORDER_NOT_FOUND");
    }

    const sessionId = await getSessionId();
    if (!sessionId) {
      throw new AppError("Session expire ho gaya. Page refresh karke dobara try karo.", 401, "NO_SESSION");
    }

    await dbConnect();
    const order = await Order.findOne({ orderId: id, sessionId });
    if (!order) {
      throw new AppError("Order nahi mila.", 404, "ORDER_NOT_FOUND");
    }

    if (order.paymentStatus === "paid") {
      return jsonOk({ order: { orderId: order.orderId, paymentStatus: order.paymentStatus } });
    }

    if (order.paymentStatus === "failed") {
      throw new AppError("Payment fail ho chuka hai. Naya order banao.", 409, "PAYMENT_FAILED");
    }

    const paidAt = new Date();
    const autoDeleteHours = await getAutoDeleteHours();

    order.paymentStatus = "paid";
    order.printStatus = "queued";
    order.paidAt = paidAt;
    order.razorpayPaymentId = `mock_${Date.now()}`;
    order.lastPaymentError = null;
    order.failureReason = null;
    order.expiresAt = new Date(paidAt.getTime() + autoDeleteHours * 60 * 60 * 1000);
    await order.save();

    return jsonOk({
      order: {
        orderId: order.orderId,
        paymentStatus: order.paymentStatus,
        printStatus: order.printStatus,
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
