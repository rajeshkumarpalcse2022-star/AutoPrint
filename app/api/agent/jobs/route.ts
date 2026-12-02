import { randomBytes } from "node:crypto";
import { getSignedDownloadUrl } from "@/lib/cloudinary";
import { STALE_PRINT_MINUTES } from "@/lib/constants";
import { dbConnect } from "@/lib/db";
import { isAgentAuthorized } from "@/lib/agent-auth";
import { AppError, handleRouteError, jsonOk } from "@/lib/http";
import { Order } from "@/lib/models/Order";
import { pageListToRange } from "@/lib/pages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    if (!isAgentAuthorized(request)) {
      throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    }

    await dbConnect();

    const staleBefore = new Date(Date.now() - STALE_PRINT_MINUTES * 60 * 1000);
    await Order.updateMany(
      {
        printStatus: "printing",
        $or: [{ printingAt: { $lte: staleBefore } }, { printingAt: null }],
      },
      { $set: { printStatus: "queued", printingAt: null, printClaimToken: null } },
    );

    const claimToken = randomBytes(24).toString("hex");
    const job = await Order.findOneAndUpdate(
      {
        paymentStatus: "paid",
        printStatus: "queued",
        fileDeleted: false,
        expiresAt: { $gt: new Date() },
      },
      { $set: { printStatus: "printing", printingAt: new Date(), printClaimToken: claimToken } },
      { new: true, sort: { paidAt: 1 } },
    ).lean();

    if (!job) {
      return jsonOk({ job: null });
    }

    let signedUrl: string;
    try {
      signedUrl = getSignedDownloadUrl(
        job.cloudinaryPublicId,
        job.cloudinaryResourceType as "image" | "raw",
        job.fileFormat,
        900,
      );
    } catch (error) {
      await Order.updateOne(
        { _id: job._id, printStatus: "printing" },
        { $set: { printStatus: "queued", printingAt: null, printClaimToken: null } },
      );
      throw error;
    }

    return jsonOk({
      job: {
        orderId: job.orderId,
        claimToken,
        fileName: job.fileName,
        fileFormat: job.fileFormat,
        resourceType: job.cloudinaryResourceType,
        signedUrl,
        paperSize: job.paperSize,
        color: job.color,
        copies: job.copies,
        duplex: job.duplex,
        pagesToPrint: job.pagesToPrint,
        pageList: job.pageList,
        pageRange: pageListToRange(job.pageList),
        printerSystemName: job.printerSystemName,
        amount: job.amount,
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
