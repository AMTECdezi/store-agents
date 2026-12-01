import { FatalError } from "workflow";
import { ApiRequestError, createReturn, notifyReturnInProcess, preauthorizeRefund } from "@/lib/api";

export interface ReturnRequest {
  orderId: string;
  reason: string;
  items: { productId: string; quantity: number }[];
}

export async function returnFlow(request: ReturnRequest) {
  "use workflow";

  await notifyCustomerStep(request.orderId);
  await preauthorizeRefundStep(request.orderId);
  const filed = await fileReturnStep(request);

  return { returnId: filed.id, status: filed.status };
}

function failFastOnClientError(err: unknown): never {
  if (err instanceof ApiRequestError && err.status >= 400 && err.status < 500 && err.status !== 429) {
    throw new FatalError(err.message);
  }
  throw err;
}

async function notifyCustomerStep(orderId: string) {
  "use step";
  await notifyReturnInProcess(orderId);
}

async function preauthorizeRefundStep(orderId: string) {
  "use step";
  try {
    const auth = await preauthorizeRefund(orderId);
    return { authorizationId: auth.id };
  } catch (err) {
    failFastOnClientError(err);
  }
}

async function fileReturnStep(request: ReturnRequest) {
  "use step";
  try {
    return await createReturn(request);
  } catch (err) {
    failFastOnClientError(err);
  }
}
fileReturnStep.maxRetries = 5;
