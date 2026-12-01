import { ApiRequestError } from "@/lib/api";
import { redactSecrets } from "@/lib/redact";

export interface ToolError {
  ok: false;
  error: string;
}

const RETRYABLE_STATUSES = new Set([0, 408, 429]);

function isClientError(err: unknown): err is ApiRequestError {
  return (
    err instanceof ApiRequestError &&
    err.status >= 400 &&
    err.status < 500 &&
    !RETRYABLE_STATUSES.has(err.status)
  );
}

/**
 * Runs one store API call for a tool. A 4xx answer (not found, invalid input)
 * becomes a result the model can explain. Network errors, 5xx and 429 are
 * rethrown so the surrounding workflow step retries them. Both paths are
 * scrubbed of server secrets before they leave the server.
 */
export async function runApiTool<T>(work: () => Promise<T>): Promise<T | ToolError> {
  try {
    return redactSecrets(await work());
  } catch (err) {
    if (isClientError(err)) {
      return { ok: false, error: redactSecrets(err.message) };
    }
    const message = err instanceof Error ? err.message : "The store service failed.";
    throw new Error(redactSecrets(message));
  }
}
