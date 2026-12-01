import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import { createUIMessageStreamResponse } from "ai";
import type { Run } from "workflow/api";

/**
 * Re-attaches a client to a running chat workflow. The raw stream is replayed
 * from the start and the transform skips UI chunks the client already has.
 */
export function resumeChatStream(req: Request, run: Run<unknown>) {
  const startIndex = Number(new URL(req.url).searchParams.get("startIndex") ?? "0");
  if (!Number.isSafeInteger(startIndex) || startIndex < 0) {
    return Response.json({ error: "startIndex must be a non-negative integer." }, { status: 400 });
  }
  return createUIMessageStreamResponse({
    stream: run
      .getReadable({ startIndex: 0 })
      .pipeThrough(createModelCallToUIChunkTransform({ uiStartIndex: startIndex })),
    headers: { "x-workflow-run-id": run.runId },
  });
}
