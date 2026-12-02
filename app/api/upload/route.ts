import { AppError, clientIp, handleRouteError, jsonOk } from "@/lib/http";
import { createUploadSignature } from "@/lib/cloudinary";
import { getOrCreateSessionId } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const limit = rateLimit(`upload-sign:${clientIp(request)}`, 30, 10 * 60 * 1000);
    if (!limit.allowed) {
      throw new AppError("Bahut zyada upload try hue. Thodi der baad try karo.", 429, "RATE_LIMITED");
    }

    const sessionId = await getOrCreateSessionId();
    const upload = createUploadSignature(sessionId);
    return jsonOk({ upload });
  } catch (error) {
    return handleRouteError(error);
  }
}
