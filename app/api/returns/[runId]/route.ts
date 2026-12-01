import { getRunOf } from "@/lib/workflows/run-guard";
import { returnFlow } from "@/lib/workflows/return-flow";

export type ReturnProgress =
  | { state: "processing" }
  | { state: "filed"; returnId: string }
  | { state: "failed" };

export async function GET(_req: Request, { params }: RouteContext<"/api/returns/[runId]">) {
  const { runId } = await params;
  const run = await getRunOf(runId, returnFlow);
  if (!run) return Response.json({ error: "Return not found." }, { status: 404 });

  const status = await run.status;
  const progress: ReturnProgress =
    status === "completed"
      ? { state: "filed", returnId: (await run.returnValue).returnId }
      : status === "failed" || status === "cancelled"
        ? { state: "failed" }
        : { state: "processing" };

  return Response.json(progress, { headers: { "cache-control": "no-store" } });
}
