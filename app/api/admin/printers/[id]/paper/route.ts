import mongoose from "mongoose";
import { requireAdmin } from "@/lib/admin-auth";
import { dbConnect } from "@/lib/db";
import { AppError, handleRouteError, jsonOk, readJson } from "@/lib/http";
import { Printer } from "@/lib/models/Printer";
import { adminPaperSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Printer id galat hai.", 400, "INVALID_ID");
    }

    const payload = adminPaperSchema.parse(await readJson(request));
    await dbConnect();

    const printer = await Printer.findById(id);
    if (!printer) throw new AppError("Printer nahi mila.", 404, "PRINTER_NOT_FOUND");

    if (payload.count < printer.reservedPages) {
      throw new AppError(
        `Active jobs ke liye ${printer.reservedPages} page reserved hain. Kam se kam itna count dalo.`,
        400,
        "PAPER_BELOW_RESERVED",
      );
    }

    printer.paperRemaining = payload.count;
    await printer.save();

    return jsonOk({
      printer,
      message:
        payload.action === "refill"
          ? "Paper refill update ho gaya."
          : "Paper count sahi kar diya.",
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
