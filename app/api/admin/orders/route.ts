import { z } from "zod";
import { requireAdmin } from "@/lib/admin-auth";
import { dbConnect } from "@/lib/db";
import { handleRouteError, jsonOk } from "@/lib/http";
import { Order } from "@/lib/models/Order";
import { serializeAdminOrder } from "@/lib/order-serializer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  paymentStatus: z.enum(["pending", "paid", "failed"]).optional(),
  printStatus: z.enum(["queued", "printing", "done", "failed"]).optional(),
  search: z.string().trim().max(100).optional(),
});

export async function GET(request: Request) {
  try {
    await requireAdmin();
    await dbConnect();

    const url = new URL(request.url);
    const query = querySchema.parse({
      page: url.searchParams.get("page") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
      paymentStatus: url.searchParams.get("paymentStatus") || undefined,
      printStatus: url.searchParams.get("printStatus") || undefined,
      search: url.searchParams.get("search") || undefined,
    });

    const filter: Record<string, unknown> = {};
    if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
    if (query.printStatus) filter.printStatus = query.printStatus;
    if (query.search) {
      const safe = query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { orderId: { $regex: safe, $options: "i" } },
        { fileName: { $regex: safe, $options: "i" } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [total, orders] = await Promise.all([
      Order.countDocuments(filter),
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean(),
    ]);

    return jsonOk({
      orders: orders.map(serializeAdminOrder),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
