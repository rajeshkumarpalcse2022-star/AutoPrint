import mongoose from "mongoose";
import { requireAdmin } from "@/lib/admin-auth";
import { dbConnect } from "@/lib/db";
import { AppError, handleRouteError, jsonOk, readJson } from "@/lib/http";
import { Order } from "@/lib/models/Order";
import { getAutoDeleteHours } from "@/lib/settings";
import { adminRefundFlagSchema } from "@/lib/validators";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const actionSchema = z.object({
  action: z.enum(["requeue", "refund", "unrefund"]),
});

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Order id galat hai.", 400, "INVALID_ID");
    }

    const raw = await readJson(request);
    let payload: { refundFlagged?: boolean; action?: "requeue" | "refund" | "unrefund" };
    try {
      payload = actionSchema.parse(raw);
    } catch {
      payload = adminRefundFlagSchema.parse(raw);
    }

    await dbConnect();
    const order = await Order.findById(id);
    if (!order) throw new AppError("Order nahi mila.", 404, "ORDER_NOT_FOUND");

    if (payload.action === "requeue") {
      if (order.paymentStatus !== "paid") {
        throw new AppError("Sirf paid orders requeue ho sakte hain.", 409, "NOT_PAID");
      }
      if (order.printStatus === "queued" || order.printStatus === "printing") {
        throw new AppError("Order pehle se queue/printing me hai.", 409, "ALREADY_ACTIVE");
      }
      if (order.fileDeleted) {
        throw new AppError("File delete ho chuki hai. Dobara upload karna padega.", 409, "FILE_DELETED");
      }
      if (order.expiresAt && order.expiresAt.getTime() < Date.now()) {
        const autoDeleteHours = await getAutoDeleteHours();
        order.expiresAt = new Date(Date.now() + autoDeleteHours * 60 * 60 * 1000);
      }

      order.printStatus = "queued";
      order.printingAt = null;
      order.printClaimToken = null;
      order.failureReason = null;
      order.completedAt = null;
      order.refundFlagged = false;
      await order.save();

      return jsonOk({ order: serializeSafe(order) });
    }

    if (payload.action === "refund") {
      order.refundFlagged = true;
      await order.save();
      return jsonOk({ order: serializeSafe(order) });
    }

    if (payload.action === "unrefund") {
      order.refundFlagged = false;
      await order.save();
      return jsonOk({ order: serializeSafe(order) });
    }

    order.refundFlagged = Boolean(payload.refundFlagged);
    await order.save();
    return jsonOk({ order: serializeSafe(order) });
  } catch (error) {
    return handleRouteError(error);
  }
}

function serializeSafe(order: {
  _id: unknown;
  orderId: string;
  paymentStatus: string;
  printStatus: string;
  refundFlagged: boolean;
}) {
  return {
    id: String(order._id),
    orderId: order.orderId,
    paymentStatus: order.paymentStatus,
    printStatus: order.printStatus,
    refundFlagged: order.refundFlagged,
  };
}
