import { timingSafeEqual } from "node:crypto";
import { PAYMENT_HOLD_MINUTES, STALE_PRINT_MINUTES } from "@/lib/constants";
import { deletePrivateAsset, listOldPrivateAssets } from "@/lib/cloudinary";
import { dbConnect } from "@/lib/db";
import { getCronSecret } from "@/lib/env";
import { getAutoDeleteHours } from "@/lib/settings";
import { Order } from "@/lib/models/Order";
import { Upload } from "@/lib/models/Upload";
import { releaseOrderReservation } from "@/lib/printers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isCronAuthorized(request: Request): boolean {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const provided = bearer || request.headers.get("x-cron-secret") || "";
  const expected = getCronSecret();
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function runCleanup() {
  await dbConnect();
  const now = new Date();
  const autoDeleteHours = await getAutoDeleteHours();
  const stalePaymentBefore = new Date(now.getTime() - PAYMENT_HOLD_MINUTES * 60 * 1000);
  const stalePrintBefore = new Date(now.getTime() - STALE_PRINT_MINUTES * 60 * 1000);

  await Order.updateMany(
    {
      printStatus: "printing",
      $or: [{ printingAt: { $lte: stalePrintBefore } }, { printingAt: null }],
    },
    { $set: { printStatus: "queued", printingAt: null, printClaimToken: null } },
  );

  let releasedReservations = 0;
  const unreleasedFailures = await Order.find({
    paymentStatus: { $in: ["paid", "failed"] },
    printStatus: "failed",
    reservationReleased: false,
    createdAt: { $lte: stalePaymentBefore },
  })
    .limit(50)
    .exec();

  for (const order of unreleasedFailures) {
    if (await releaseOrderReservation(order._id, order.printerId, order.paperRequired)) {
      releasedReservations += 1;
    }
  }

  let cancelledPending = 0;
  const pendingOrders = await Order.find({
    paymentStatus: "pending",
    createdAt: { $lte: stalePaymentBefore },
  })
    .limit(50)
    .exec();

  for (const order of pendingOrders) {
    const cancelled = await Order.findOneAndUpdate(
      { _id: order._id, paymentStatus: "pending" },
      {
        $set: {
          paymentStatus: "failed",
          printStatus: "failed",
          failureReason: "Payment time out ho gaya",
          completedAt: now,
          expiresAt: new Date(now.getTime() + autoDeleteHours * 60 * 60 * 1000),
        },
      },
      { new: true },
    );

    if (!cancelled) continue;

    await releaseOrderReservation(cancelled._id, cancelled.printerId, cancelled.paperRequired);
    cancelledPending += 1;
  }

  let deletedFiles = 0;
  const expiredOrders = await Order.find({
    fileDeleted: false,
    expiresAt: { $lte: now },
    printStatus: { $ne: "printing" },
  })
    .limit(50)
    .exec();

  for (const order of expiredOrders) {
    let terminalOrder = order;

    if (
      order.paymentStatus === "paid" &&
      order.printStatus !== "done" &&
      order.printStatus !== "failed"
    ) {
      const failed = await Order.findOneAndUpdate(
        {
          _id: order._id,
          paymentStatus: "paid",
          printStatus: order.printStatus,
          fileDeleted: false,
        },
        {
          $set: {
            printStatus: "failed",
            refundFlagged: true,
            failureReason: "File expire ho gayi, print nahi hua",
            completedAt: order.completedAt ?? now,
          },
        },
        { new: true },
      );

      if (!failed) continue;
      terminalOrder = failed;
    }

    if (terminalOrder.printStatus !== "done") {
      await releaseOrderReservation(
        terminalOrder._id,
        terminalOrder.printerId,
        terminalOrder.paperRequired,
      );
    }

    const deleted = await deletePrivateAsset(
      terminalOrder.cloudinaryPublicId,
      terminalOrder.cloudinaryResourceType,
    );
    if (deleted) {
      const marked = await Order.updateOne(
        { _id: terminalOrder._id, fileDeleted: false },
        { $set: { fileDeleted: true, fileDeletedAt: now } },
      );
      if (marked.modifiedCount > 0) deletedFiles += 1;
    }
  }

  let deletedOrphanUploads = 0;
  const orphanUploads = await Upload.find({
    used: false,
    expiresAt: { $lte: now },
  })
    .limit(50)
    .exec();

  for (const upload of orphanUploads) {
    const deleted = await deletePrivateAsset(
      upload.cloudinaryPublicId,
      upload.cloudinaryResourceType,
    );
    if (deleted) {
      await Upload.deleteOne({ _id: upload._id });
      deletedOrphanUploads += 1;
    }
  }

  let deletedCloudinaryOrphans = 0;
  try {
    const assetCutoff = new Date(now.getTime() - autoDeleteHours * 60 * 60 * 1000);
    const oldAssets = await listOldPrivateAssets(assetCutoff);
    if (oldAssets.length > 0) {
      const publicIds = oldAssets.map((asset) => asset.publicId);
      const [orderRefs, uploadRefs] = await Promise.all([
        Order.find({ cloudinaryPublicId: { $in: publicIds }, fileDeleted: false })
          .select("cloudinaryPublicId")
          .lean(),
        Upload.find({ cloudinaryPublicId: { $in: publicIds } })
          .select("cloudinaryPublicId")
          .lean(),
      ]);
      const referenced = new Set<string>([
        ...orderRefs.map((order) => order.cloudinaryPublicId),
        ...uploadRefs.map((upload) => upload.cloudinaryPublicId),
      ]);

      for (const asset of oldAssets) {
        if (referenced.has(asset.publicId)) continue;
        if (await deletePrivateAsset(asset.publicId, asset.resourceType)) {
          deletedCloudinaryOrphans += 1;
        }
      }
    }
  } catch (error) {
    console.warn(
      "[autoprint] Cloudinary orphan cleanup failed:",
      error instanceof Error ? error.message : "unknown error",
    );
  }

  const uploadRecordCutoff = new Date(now.getTime() - autoDeleteHours * 60 * 60 * 1000);
  await Upload.deleteMany({ used: true, createdAt: { $lte: uploadRecordCutoff } });

  return {
    cancelledPending,
    releasedReservations,
    deletedFiles,
    deletedOrphanUploads,
    deletedCloudinaryOrphans,
    autoDeleteHours,
    at: now.toISOString(),
  };
}

async function handle(request: Request) {
  try {
    if (!isCronAuthorized(request)) {
      return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    const result = await runCleanup();
    return Response.json({ ok: true, ...result });
  } catch (error) {
    console.error(
      "[autoprint] Cleanup error:",
      error instanceof Error ? error.message : "unknown error",
    );
    return Response.json({ ok: false, error: "Cleanup failed" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
