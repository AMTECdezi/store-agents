/**
 * Shared constants for the demo-grade admin gate.
 *
 * Imported by `proxy.ts` (cookie check), `lib/admin-actions.ts` (login and
 * logout) and `lib/admin-session.ts` (route handler check), so the password
 * and cookie name live in exactly one place.
 *
 * DEMO ONLY: the password is a hardcoded literal. The cookie holds a SHA-256
 * digest of it rather than the password itself, so the password never leaves
 * the server, but the token is still static. Replace with a real identity
 * provider before shipping anything user-facing.
 */
export const ADMIN_PASSWORD = "letmeinadminagent";
export const ADMIN_COOKIE_NAME = "admin_auth";

export async function adminSessionToken(): Promise<string> {
  const bytes = new TextEncoder().encode(`ship-it-shop-admin:${ADMIN_PASSWORD}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function isAdminToken(value: string | undefined): Promise<boolean> {
  if (!value) return false;
  const expected = await adminSessionToken();
  if (value.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < value.length; i++) diff |= value.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
