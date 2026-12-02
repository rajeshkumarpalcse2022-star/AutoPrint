import { dbConnect } from "@/lib/db";
import { AppError, handleRouteError, jsonOk } from "@/lib/http";
import { Order } from "@/lib/models/Order";
import { serializeCustomerOrder } from "@/lib/order-serializer";
import { getSessionId } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!/^AP[A-Z0-9]{8,16}$/.test(id)) {
      throw new AppError("Order nahi mila.", 404, "ORDER_NOT_FOUND");
    }

    const sessionId = await getSessionId();
    if (!sessionId) {
      throw new AppError("Session expire ho gaya. Naya print shuru karo.", 401, "NO_SESSION");
    }

    await dbConnect();
    const order = await Order.findOne({ orderId: id, sessionId }).lean();
    if (!order) {
      throw new AppError("Order nahi mila.", 404, "ORDER_NOT_FOUND");
    }

    return jsonOk({ order: serializeCustomerOrder(order) });
  } catch (error) {
    return handleRouteError(error);
  }
}
