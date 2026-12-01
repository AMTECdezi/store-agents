import { resumeChatStream } from "@/lib/chat-stream";
import { chatFlow } from "@/lib/workflows/chat-flow";
import { getRunOf } from "@/lib/workflows/run-guard";

export async function GET(req: Request, { params }: RouteContext<"/api/chat/[id]/stream">) {
  const { id } = await params;
  const run = await getRunOf(id, chatFlow);
  if (!run) return Response.json({ error: "Conversation not found." }, { status: 404 });
  return resumeChatStream(req, run);
}
