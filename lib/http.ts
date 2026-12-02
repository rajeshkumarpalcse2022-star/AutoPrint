import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class AppError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = "BAD_REQUEST") {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export function jsonOk<T extends Record<string, unknown>>(data: T, status = 200) {
  return NextResponse.json(
    { ok: true, ...data },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export function jsonError(
  message: string,
  status = 400,
  code = "BAD_REQUEST",
  extra: Record<string, unknown> = {},
) {
  return NextResponse.json(
    { ok: false, error: message, code, ...extra },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export function handleRouteError(error: unknown) {
  if (error instanceof AppError) {
    return jsonError(error.message, error.status, error.code);
  }
  if (error instanceof ZodError) {
    return jsonError("Kuch details galat hain. Dobara check karo.", 400, "INVALID_INPUT");
  }
  console.error("[autoprint] route error:", error instanceof Error ? error.message : "unknown error");
  return jsonError("Kuch problem hui, dobara try karo.", 500, "INTERNAL_ERROR");
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError("Request galat format me hai.", 400, "INVALID_JSON");
  }
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "local";
}
