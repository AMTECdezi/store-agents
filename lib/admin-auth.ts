/**
 * Demo-grade admin gate shared by `proxy.ts`, `lib/admin-actions.ts` and
 * `lib/admin-session.ts`.
 *
 * The password comes from the server-only `ADMIN_PASSWORD` env var. The
 * session cookie is an HMAC of the password keyed by `ADMIN_SESSION_SECRET`,
 * so it can't be derived from the password alone, and changing either value
 * signs everyone out. If either variable is missing, sign-in fails closed.
 */
export const ADMIN_COOKIE_NAME = "admin_auth";

const encoder = new TextEncoder();

function readAdminConfig(): { password: string; sessionSecret: string } | null {
  const password = process.env.ADMIN_PASSWORD;
  const sessionSecret = process.env.ADMIN_SESSION_SECRET;
  if (password && sessionSecret) return { password, sessionSecret };
  const missing = [!password && "ADMIN_PASSWORD", !sessionSecret && "ADMIN_SESSION_SECRET"].filter(Boolean);
  console.error(`[admin] ${missing.join(" and ")} not set. Admin sign-in is disabled until it is.`);
  return null;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(signature), (b) => b.toString(16).padStart(2, "0")).join("");
}

function equalInConstantTime(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Returns a session token when the password is right, otherwise null. */
export async function createAdminSession(candidate: string): Promise<string | null> {
  const config = readAdminConfig();
  if (!config) return null;
  const [given, expected] = await Promise.all([
    hmacHex(config.sessionSecret, `password:${candidate}`),
    hmacHex(config.sessionSecret, `password:${config.password}`),
  ]);
  if (!equalInConstantTime(given, expected)) return null;
  return hmacHex(config.sessionSecret, `session:v1:${config.password}`);
}

export async function isAdminToken(value: string | undefined): Promise<boolean> {
  if (!value) return false;
  const config = readAdminConfig();
  if (!config) return false;
  return equalInConstantTime(value, await hmacHex(config.sessionSecret, `session:v1:${config.password}`));
}
