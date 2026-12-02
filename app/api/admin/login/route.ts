import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import {
  adminCookieOptions,
  createAdminToken,
} from "@/lib/admin-auth";
import { ADMIN_COOKIE } from "@/lib/constants";
import { getAdminPasswordHash } from "@/lib/env";
import { AppError, clientIp, handleRouteError, jsonOk, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { adminLoginSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const limit = rateLimit(`admin-login:${clientIp(request)}`, 6, 10 * 60 * 1000);
    if (!limit.allowed) {
      throw new AppError(
        `Bahut zyada login attempts. ${limit.retryAfterSeconds} second baad try karo.`,
        429,
        "RATE_LIMITED",
      );
    }

    const payload = adminLoginSchema.parse(await readJson(request));
    const passwordHash = getAdminPasswordHash();
    const valid = await bcrypt.compare(payload.password, passwordHash);

    if (!valid) {
      throw new AppError("Password galat hai.", 401, "INVALID_PASSWORD");
    }

    const store = await cookies();
    store.set(ADMIN_COOKIE, createAdminToken(), adminCookieOptions());

    return jsonOk({ authenticated: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
