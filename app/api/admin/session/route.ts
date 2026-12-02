import { isAdminAuthenticated } from "@/lib/admin-auth";
import { handleRouteError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const authenticated = await isAdminAuthenticated();
    return jsonOk({ authenticated });
  } catch (error) {
    return handleRouteError(error);
  }
}
