import { requireAdmin } from "@/lib/admin-auth";
import { AGENT_ONLINE_WINDOW_SECONDS } from "@/lib/constants";
import { startOfShopDay } from "@/lib/dates";
import { dbConnect } from "@/lib/db";
import { handleRouteError, jsonOk } from "@/lib/http";
import { getSettings } from "@/lib/models/Settings";
import { Order } from "@/lib/models/Order";
import { serializeAdminOrder } from "@/lib/order-serializer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    await dbConnect();

    const start = startOfShopDay();
    const settings = await getSettings();

    const [doneStats, incomeStats, failedJobs, pendingJobs, recentOrders] = await Promise.all([
      Order.aggregate([
        {
          $match: {
            paymentStatus: "paid",
            printStatus: "done",
            paidAt: { $gte: start },
          },
        },
        {
          $group: {
            _id: null,
            ordersDone: { $sum: 1 },
            pagesPrinted: { $sum: { $multiply: ["$pagesToPrint", "$copies"] } },
          },
        },
      ]),
      Order.aggregate([
        {
          $match: {
            paymentStatus: "paid",
            paidAt: { $gte: start },
          },
        },
        { $group: { _id: null, incomePaise: { $sum: "$amountPaise" } } },
      ]),
      Order.countDocuments({
        paymentStatus: "paid",
        printStatus: "failed",
        createdAt: { $gte: start },
      }),
      Order.countDocuments({
        paymentStatus: "paid",
        printStatus: { $in: ["queued", "printing"] },
      }),
      Order.find().sort({ createdAt: -1 }).limit(15).lean(),
    ]);

    const agentOnline = Boolean(
      settings?.agentLastSeen &&
        Date.now() - new Date(settings.agentLastSeen).getTime() < AGENT_ONLINE_WINDOW_SECONDS * 1000,
    );

    return jsonOk({
      summary: {
        ordersDone: doneStats[0]?.ordersDone ?? 0,
        pagesPrinted: doneStats[0]?.pagesPrinted ?? 0,
        incomePaise: incomeStats[0]?.incomePaise ?? 0,
        failedJobs,
        pendingJobs,
        agentOnline,
        agentLastSeen: settings?.agentLastSeen ?? null,
        recentOrders: recentOrders.map(serializeAdminOrder),
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
