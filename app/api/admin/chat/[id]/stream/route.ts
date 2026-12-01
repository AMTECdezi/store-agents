import { rejectUnlessAdmin } from "@/lib/admin-session";
import { resumeChatStream } from "@/lib/chat-stream";
import { adminChatFlow } from "@/lib/workflows/admin-chat-flow";
import { getRunOf } from "@/lib/workflows/run-guard";

export async function GET(req: Request, { params }: RouteContext<"/api/admin/chat/[id]/stream">) {
  const denied = await rejectUnlessAdmin();
  if (denied) return denied;

  const { id } = await params;
  const run = await getRunOf(id, adminChatFlow);
  if (!run) return Response.json({ error: "Conversation not found." }, { status: 404 });
  return resumeChatStream(req, run);
}
