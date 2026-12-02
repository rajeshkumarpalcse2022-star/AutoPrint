import { timingSafeEqual } from "node:crypto";
import { getAgentApiKey } from "@/lib/env";

export function isAgentAuthorized(request: Request): boolean {
  const provided = request.headers.get("x-api-key");
  if (!provided) return false;

  const expected = getAgentApiKey();
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
