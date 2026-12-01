import { ADMIN_PASSWORD } from "@/lib/admin-auth";

const SECRETS = [process.env.BYPASS_SECRET, ADMIN_PASSWORD].filter(
  (value): value is string => typeof value === "string" && value.length >= 8,
);

export function redactSecrets<T>(value: T): T {
  const json = JSON.stringify(value);
  if (json === undefined) return value;
  const redacted = SECRETS.reduce(
    (text, secret) => text.split(secret).join("[redacted]"),
    json,
  );
  return redacted === json ? value : JSON.parse(redacted);
}
