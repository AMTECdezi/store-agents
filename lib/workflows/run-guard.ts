import { getRun, type Run } from "workflow/api";

function workflowIdOf(workflow: unknown): string | undefined {
  if (typeof workflow !== "function" || !("workflowId" in workflow)) return undefined;
  return typeof workflow.workflowId === "string" ? workflow.workflowId : undefined;
}

/**
 * Looks up a run only if it was started from the given workflow, so a run id
 * from one agent can never be read through another agent's routes.
 */
export async function getRunOf<TResult>(
  runId: string,
  workflow: (...args: never[]) => Promise<TResult>,
): Promise<Run<TResult> | null> {
  const expected = workflowIdOf(workflow);
  if (!expected || !/^[A-Za-z0-9_-]{1,128}$/.test(runId)) return null;
  const run = getRun<TResult>(runId);
  try {
    if (!(await run.exists)) return null;
    return (await run.workflowName) === expected ? run : null;
  } catch {
    return null;
  }
}
