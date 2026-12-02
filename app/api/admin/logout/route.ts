import { cookies } from "next/headers";
import { ADMIN_COOKIE } from "@/lib/constants";
import { handleRouteError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const store = await cookies();
    store.delete(ADMIN_COOKIE);
    return jsonOk({ authenticated: false });
  } catch (error) {
    return handleRouteError(error);
  }
}
