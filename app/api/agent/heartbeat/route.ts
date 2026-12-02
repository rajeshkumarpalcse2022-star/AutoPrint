import { dbConnect } from "@/lib/db";
import { isAgentAuthorized } from "@/lib/agent-auth";
import { getSettings, Settings } from "@/lib/models/Settings";
import { Order } from "@/lib/models/Order";
import { Printer } from "@/lib/models/Printer";
import { AppError, handleRouteError, jsonOk, readJson } from "@/lib/http";
import { agentHeartbeatSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!isAgentAuthorized(request)) {
      throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const payload = agentHeartbeatSchema.parse(await readJson(request));
    await dbConnect();
    await getSettings();

    const now = new Date();
    const detectedPrinters = payload.printers.map((printer) => ({
      systemName: printer.systemName,
      name: printer.name,
      driverName: printer.driverName,
      portName: printer.portName,
      lastSeen: now,
    }));

    await Settings.updateOne(
      { key: "main" },
      {
        $set: {
          agentLastSeen: now,
          detectedPrinters,
        },
      },
      { upsert: true },
    );

    if (detectedPrinters.length > 0) {
      await Printer.updateMany(
        { systemName: { $in: detectedPrinters.map((printer) => printer.systemName) } },
        { $set: { lastSeen: now } },
      );
    }

    if (payload.activeOrderId) {
      await Order.updateOne(
        { orderId: payload.activeOrderId, printStatus: "printing" },
        { $set: { printingAt: now } },
      );
    }

    return jsonOk({ receivedAt: now.toISOString() });
  } catch (error) {
    return handleRouteError(error);
  }
}
