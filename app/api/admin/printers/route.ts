import { requireAdmin } from "@/lib/admin-auth";
import { dbConnect } from "@/lib/db";
import { AppError, handleRouteError, jsonOk, readJson } from "@/lib/http";
import { Printer } from "@/lib/models/Printer";
import { adminPrinterCreateSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    await dbConnect();
    const printers = await Printer.find().sort({ createdAt: 1 }).lean();
    return jsonOk({ printers });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const payload = adminPrinterCreateSchema.parse(await readJson(request));
    await dbConnect();

    const existing = await Printer.findOne({ systemName: payload.systemName }).lean();
    if (existing) {
      throw new AppError("Is printer ka setup pehle se hai.", 409, "PRINTER_EXISTS");
    }

    const printer = await Printer.create({ ...payload, reservedPages: 0, totalPrinted: 0 });
    return jsonOk({ printer }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
