import { safeValidateUIMessages, type UIMessage } from "ai";

const MAX_MESSAGES = 60;
const MAX_BODY_BYTES = 200_000;

/**
 * Parses a chat POST body into validated UI messages. Anything else gets a
 * 400 before a workflow run is started.
 */
export async function readChatMessages(
  req: Request,
): Promise<{ ok: true; messages: UIMessage[] } | { ok: false; response: Response }> {
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) {
    return { ok: false, response: Response.json({ error: "Conversation is too long." }, { status: 413 }) };
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { ok: false, response: Response.json({ error: "Invalid JSON." }, { status: 400 }) };
  }
  const raw = typeof body === "object" && body !== null && "messages" in body ? body.messages : undefined;
  const result = await safeValidateUIMessages({ messages: raw });
  if (!result.success) {
    return { ok: false, response: Response.json({ error: "Invalid messages." }, { status: 400 }) };
  }
  if (result.data.length > MAX_MESSAGES) {
    return { ok: false, response: Response.json({ error: "Conversation is too long." }, { status: 413 }) };
  }
  return { ok: true, messages: result.data };
}
