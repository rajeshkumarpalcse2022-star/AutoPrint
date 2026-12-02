import { Order } from "@/lib/models/Order";
import { Printer } from "@/lib/models/Printer";

type LeanPrinter = {
  _id: unknown;
  name: string;
  systemName: string;
  color: boolean;
  paperSize: "A4" | "A3";
  duplex: boolean;
  rateBW: number;
  rateColor: number;
  rateDuplexExtra: number;
  paperRemaining: number;
  reservedPages: number;
  active: boolean;
};

function availableCapacity(printer: Pick<LeanPrinter, "paperRemaining" | "reservedPages">) {
  return Math.max(0, printer.paperRemaining - printer.reservedPages);
}

export async function getPublicPrinterAvailability(): Promise<{
  paperSizes: Array<"A4" | "A3">;
  blackWhite: boolean;
  color: boolean;
  duplex: boolean;
}> {
  const printers = (await Printer.find({ active: true })
    .select("color paperSize duplex paperRemaining reservedPages")
    .lean()) as Array<
    Pick<LeanPrinter, "color" | "paperSize" | "duplex" | "paperRemaining" | "reservedPages">
  >;

  const usable = printers.filter((printer) => availableCapacity(printer) > 0);
  const sizes = new Set<"A4" | "A3">();
  usable.forEach((printer) => sizes.add(printer.paperSize));

  return {
    paperSizes: Array.from(sizes),
    blackWhite: usable.some((printer) => !printer.color),
    color: usable.some((printer) => printer.color),
    duplex: usable.some((printer) => printer.duplex !== false),
  };
}

export async function findBestPrinter(
  paperSize: "A4" | "A3",
  color: boolean,
  paperRequired: number,
  duplex = false,
): Promise<LeanPrinter | null> {
  const printers = (await Printer.find({ active: true, paperSize, color }).lean()) as LeanPrinter[];

  const candidates = printers
    .filter((printer) => availableCapacity(printer) >= paperRequired)
    .filter((printer) => !duplex || printer.duplex !== false)
    .sort((a, b) => availableCapacity(b) - availableCapacity(a));

  return candidates[0] ?? null;
}

export async function reservePrinter(
  paperSize: "A4" | "A3",
  color: boolean,
  paperRequired: number,
  duplex = false,
): Promise<LeanPrinter | null> {
  const printers = (await Printer.find({ active: true, paperSize, color }).lean()) as LeanPrinter[];

  const candidates = printers
    .filter((printer) => availableCapacity(printer) >= paperRequired)
    .filter((printer) => !duplex || printer.duplex !== false)
    .sort((a, b) => availableCapacity(b) - availableCapacity(a));

  for (const candidate of candidates) {
    const reserved = await Printer.findOneAndUpdate(
      {
        _id: candidate._id,
        active: true,
        paperSize,
        color,
        $expr: {
          $gte: [{ $subtract: ["$paperRemaining", "$reservedPages"] }, paperRequired],
        },
      },
      { $inc: { reservedPages: paperRequired } },
      { new: true },
    ).lean();

    if (reserved) return reserved as LeanPrinter;
  }

  return null;
}

export async function releaseReservation(printerId: unknown, paperRequired: number): Promise<void> {
  if (paperRequired <= 0) return;
  await Printer.updateOne({ _id: printerId }, [
    {
      $set: {
        reservedPages: {
          $max: [0, { $subtract: [{ $ifNull: ["$reservedPages", 0] }, paperRequired] }],
        },
      },
    },
  ]);
}

export async function releaseOrderReservation(
  orderId: unknown,
  printerId: unknown,
  paperRequired: number,
): Promise<boolean> {
  if (paperRequired <= 0) return false;

  const claimed = await Order.findOneAndUpdate(
    { _id: orderId, reservationReleased: false },
    { $set: { reservationReleased: true } },
    { new: true },
  )
    .select("_id")
    .lean();

  if (!claimed) return false;

  try {
    await releaseReservation(printerId, paperRequired);
    return true;
  } catch (error) {
    await Order.updateOne(
      { _id: orderId, reservationReleased: true },
      { $set: { reservationReleased: false } },
    ).catch(() => undefined);
    throw error;
  }
}

export async function settlePrintedPaper(printerId: unknown, paperRequired: number): Promise<void> {
  if (paperRequired <= 0) return;
  await Printer.updateOne({ _id: printerId }, [
    {
      $set: {
        paperRemaining: {
          $max: [0, { $subtract: [{ $ifNull: ["$paperRemaining", 0] }, paperRequired] }],
        },
        reservedPages: {
          $max: [0, { $subtract: [{ $ifNull: ["$reservedPages", 0] }, paperRequired] }],
        },
        totalPrinted: {
          $add: [{ $ifNull: ["$totalPrinted", 0] }, paperRequired],
        },
      },
    },
  ]);
}
