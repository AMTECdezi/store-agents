import { cookies } from "next/headers";
import { ADMIN_COOKIE_NAME, isAdminToken } from "./admin-auth";

/**
 * Second check for admin route handlers, behind proxy.ts. Returns a 401
 * response when the request has no valid admin session, otherwise null.
 */
export async function rejectUnlessAdmin(): Promise<Response | null> {
  const store = await cookies();
  if (await isAdminToken(store.get(ADMIN_COOKIE_NAME)?.value)) return null;
  return Response.json({ error: "Admin sign-in required." }, { status: 401 });
}
