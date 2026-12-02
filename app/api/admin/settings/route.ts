import { requireAdmin } from "@/lib/admin-auth";
import { AGENT_ONLINE_WINDOW_SECONDS } from "@/lib/constants";
import { dbConnect } from "@/lib/db";
import { isCloudinaryConfigured, isRazorpayConfigured } from "@/lib/env";
import { handleRouteError, jsonOk, readJson } from "@/lib/http";
import { getSettings, Settings } from "@/lib/models/Settings";
import { adminSettingsSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    await dbConnect();
    const settings = await getSettings();
    const agentOnline = Boolean(
      settings?.agentLastSeen &&
        Date.now() - new Date(settings.agentLastSeen).getTime() < AGENT_ONLINE_WINDOW_SECONDS * 1000,
    );

    return jsonOk({
      settings: {
        autoDeleteHours: settings?.autoDeleteHours ?? 24,
        agentLastSeen: settings?.agentLastSeen ?? null,
        agentOnline,
        detectedPrinters: settings?.detectedPrinters ?? [],
        scannerConfig: settings?.scannerConfig ?? { enabled: false },
        razorpayConfigured: isRazorpayConfigured(),
        cloudinaryConfigured: isCloudinaryConfigured(),
        paymentMode: isRazorpayConfigured() ? ("razorpay" as const) : ("mock" as const),
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireAdmin();
    const payload = adminSettingsSchema.parse(await readJson(request));
    await dbConnect();
    await getSettings();
    await Settings.updateOne(
      { key: "main" },
      { $set: { autoDeleteHours: payload.autoDeleteHours } },
    );
    return jsonOk({ settings: { autoDeleteHours: payload.autoDeleteHours } });
  } catch (error) {
    return handleRouteError(error);
  }
}
