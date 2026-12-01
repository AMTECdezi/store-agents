import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import { createUIMessageStreamResponse } from "ai";
import { start } from "workflow/api";
import { rejectUnlessAdmin } from "@/lib/admin-session";
import { readChatMessages } from "@/lib/chat-request";
import { adminChatFlow } from "@/lib/workflows/admin-chat-flow";

export async function POST(req: Request) {
  const denied = await rejectUnlessAdmin();
  if (denied) return denied;

  const parsed = await readChatMessages(req);
  if (!parsed.ok) return parsed.response;

  const run = await start(adminChatFlow, [parsed.messages]);

  return createUIMessageStreamResponse({
    stream: run.readable.pipeThrough(createModelCallToUIChunkTransform()),
    headers: { "x-workflow-run-id": run.runId },
  });
}
