const SECRETS = [
  process.env.BYPASS_SECRET,
  process.env.ADMIN_PASSWORD,
  process.env.ADMIN_SESSION_SECRET,
].filter((value): value is string => typeof value === "string" && value.length >= 8);

export function redactSecrets<T>(value: T): T {
  const json = JSON.stringify(value);
  if (json === undefined) return value;
  const redacted = SECRETS.reduce(
    (text, secret) => text.split(secret).join("[redacted]"),
    json,
  );
  return redacted === json ? value : JSON.parse(redacted);
}
