import { Sandbox } from "@vercel/sandbox";

export const SANDBOX_ROOT = "/vercel/sandbox";
export const MEMORY_FILE = "memories.md";

const SANDBOX_NAME = `store-admin-agent-${process.env.VERCEL_ENV ?? "development"}`;

/**
 * The admin agent's one persistent sandbox. Its filesystem is snapshotted
 * when a session stops and restored on the next call, so fetched data,
 * scripts and the memory file survive between conversations. It has no
 * network access and no environment variables: everything it computes on is
 * written into it by application code.
 */
export function getAdminSandbox() {
  return Sandbox.getOrCreate({
    name: SANDBOX_NAME,
    networkPolicy: "deny-all",
    timeout: 15 * 60_000,
    snapshotExpiration: 0,
  });
}

export async function readSandboxText(path: string): Promise<string | null> {
  const sandbox = await getAdminSandbox();
  const buffer = await sandbox.readFileToBuffer({ path, cwd: SANDBOX_ROOT });
  return buffer ? buffer.toString("utf8") : null;
}

export async function writeSandboxJson(path: string, value: unknown) {
  const sandbox = await getAdminSandbox();
  await sandbox.writeFiles([{ path: `${SANDBOX_ROOT}/${path}`, content: JSON.stringify(value, null, 1) }]);
}
