import mongoose from "mongoose";
import { requireAdmin } from "@/lib/admin-auth";
import { dbConnect } from "@/lib/db";
import { AppError, handleRouteError, jsonOk, readJson } from "@/lib/http";
import { Order } from "@/lib/models/Order";
import { Printer } from "@/lib/models/Printer";
import { adminPrinterUpdateSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Printer id galat hai.", 400, "INVALID_ID");
    }

    const payload = adminPrinterUpdateSchema.parse(await readJson(request));
    await dbConnect();

    const printer = await Printer.findById(id);
    if (!printer) throw new AppError("Printer nahi mila.", 404, "PRINTER_NOT_FOUND");

    if (payload.systemName && payload.systemName !== printer.systemName) {
      const existing = await Printer.findOne({ systemName: payload.systemName, _id: { $ne: id } }).lean();
      if (existing) throw new AppError("Is system printer ka setup pehle se hai.", 409, "PRINTER_EXISTS");
    }

    if (
      typeof payload.paperRemaining === "number" &&
      payload.paperRemaining < printer.reservedPages
    ) {
      throw new AppError(
        `Itne paper se active jobs kam nahi honge. Kam se kam ${printer.reservedPages} rakho.`,
        400,
        "PAPER_BELOW_RESERVED",
      );
    }

    Object.assign(printer, payload);
    await printer.save();
    return jsonOk({ printer });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Printer id galat hai.", 400, "INVALID_ID");
    }

    await dbConnect();
    const activeJobs = await Order.countDocuments({
      printerId: id,
      paymentStatus: "paid",
      printStatus: { $in: ["queued", "printing"] },
    });

    if (activeJobs > 0) {
      throw new AppError("Is printer par active jobs hain. Pehle unhe complete hone do.", 409, "ACTIVE_JOBS");
    }

    await Printer.deleteOne({ _id: id });
    return jsonOk({ deleted: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
