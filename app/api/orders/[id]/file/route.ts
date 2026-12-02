import { deleteOrderFileAsset } from "@/lib/upload-cleanup";
import { dbConnect } from "@/lib/db";
import { AppError, handleRouteError, jsonOk } from "@/lib/http";
import { Order } from "@/lib/models/Order";
import { getSessionId } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!/^AP[A-Z0-9]{8,16}$/.test(id)) {
      throw new AppError("Order nahi mila.", 404, "ORDER_NOT_FOUND");
    }

    const sessionId = await getSessionId();
    if (!sessionId) {
      throw new AppError("Session expire ho gaya.", 401, "NO_SESSION");
    }

    await dbConnect();
    const order = await Order.findOne({ orderId: id, sessionId });
    if (!order) {
      throw new AppError("Order nahi mila.", 404, "ORDER_NOT_FOUND");
    }

    if (order.fileDeleted) {
      return jsonOk({ deleted: true, alreadyDeleted: true });
    }

    if (order.paymentStatus === "pending" || order.printStatus === "queued" || order.printStatus === "printing") {
      throw new AppError("Print complete hone ke baad file delete kar sakte ho.", 409, "PRINT_IN_PROGRESS");
    }

    const deleted = await deleteOrderFileAsset({
      cloudinaryPublicId: order.cloudinaryPublicId,
      cloudinaryResourceType: order.cloudinaryResourceType as "image" | "raw",
    });

    if (!deleted) {
      throw new AppError("File delete nahi hui. Thodi der baad dobara try karo.", 502, "DELETE_FAILED");
    }

    order.fileDeleted = true;
    order.fileDeletedAt = new Date();
    await order.save();

    return jsonOk({ deleted: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
