import { dbConnect } from "@/lib/db";
import { isRazorpayConfigured } from "@/lib/env";
import { handleRouteError, jsonOk } from "@/lib/http";
import { getPublicPrinterAvailability } from "@/lib/printers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await dbConnect();
    const availability = await getPublicPrinterAvailability();
    return jsonOk({
      availability,
      paymentMode: isRazorpayConfigured() ? "razorpay" : "mock",
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
