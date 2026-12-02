import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/constants";

const SESSION_PATTERN = /^[a-f0-9]{64}$/;

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24,
  };
}

export async function getSessionId(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(SESSION_COOKIE)?.value;
  return value && SESSION_PATTERN.test(value) ? value : null;
}

export async function getOrCreateSessionId(): Promise<string> {
  const existing = await getSessionId();
  if (existing) return existing;

  const sessionId = randomBytes(32).toString("hex");
  const store = await cookies();
  store.set(SESSION_COOKIE, sessionId, cookieOptions());
  return sessionId;
}
