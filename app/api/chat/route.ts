import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import { createUIMessageStreamResponse } from "ai";
import { start } from "workflow/api";
import { readChatMessages } from "@/lib/chat-request";
import { chatFlow } from "@/lib/workflows/chat-flow";

export async function POST(req: Request) {
  const parsed = await readChatMessages(req);
  if (!parsed.ok) return parsed.response;

  const run = await start(chatFlow, [parsed.messages]);

  return createUIMessageStreamResponse({
    stream: run.readable.pipeThrough(createModelCallToUIChunkTransform()),
    headers: { "x-workflow-run-id": run.runId },
  });
}
