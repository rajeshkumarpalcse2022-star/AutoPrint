import { dbConnect } from "@/lib/db";
import { isAgentAuthorized } from "@/lib/agent-auth";
import { AppError, handleRouteError, jsonOk, readJson } from "@/lib/http";
import { Order } from "@/lib/models/Order";
import { releaseOrderReservation, settlePrintedPaper } from "@/lib/printers";
import { agentResultSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    if (!isAgentAuthorized(request)) {
      throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    }

    const { id } = await context.params;
    const payload = agentResultSchema.parse(await readJson(request));
    await dbConnect();

    const existing = await Order.findOne({ orderId: id }).lean();
    if (!existing) {
      throw new AppError("Job nahi mila.", 404, "JOB_NOT_FOUND");
    }

    if (existing.printStatus === "done") {
      return jsonOk({ idempotent: true, printStatus: existing.printStatus });
    }

    if (existing.printStatus === "failed") {
      await releaseOrderReservation(existing._id, existing.printerId, existing.paperRequired);
      if (existing.paymentStatus === "paid" && !existing.refundFlagged) {
        await Order.updateOne({ orderId: id }, { $set: { refundFlagged: true } });
      }
      return jsonOk({ idempotent: true, printStatus: existing.printStatus });
    }

    if (
      existing.printStatus === "printing" &&
      existing.printClaimToken !== payload.claimToken
    ) {
      throw new AppError("Job claim purana hai.", 409, "STALE_CLAIM");
    }

    const completedAt = new Date();
    const updated = await Order.findOneAndUpdate(
      { orderId: id, printStatus: "printing", printClaimToken: payload.claimToken },
      {
        $set: {
          printStatus: payload.success ? "done" : "failed",
          completedAt,
          printingAt: null,
          printClaimToken: null,
          refundFlagged: payload.success ? existing.refundFlagged : true,
          failureReason: payload.success
            ? null
            : (payload.message || "Printer ne job fail kar di").slice(0, 500),
        },
      },
      { new: true },
    );

    if (!updated) {
      throw new AppError("Job already update ho chuka hai.", 409, "JOB_STATE_CHANGED");
    }

    if (payload.success) {
      await settlePrintedPaper(updated.printerId, updated.paperRequired);
    } else {
      await releaseOrderReservation(updated._id, updated.printerId, updated.paperRequired);
    }

    return jsonOk({
      orderId: updated.orderId,
      printStatus: updated.printStatus,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
