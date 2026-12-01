import { tool } from "ai";
import { start } from "workflow/api";
import { z } from "zod";
import { getOrder } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { returnFlow } from "@/lib/workflows/return-flow";
import { getAllCategories, getProductDetails, searchProducts } from "./catalog";
import { runApiTool } from "./run-tool";

const returnOrderInput = z.object({
  orderId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{1,32}$/)
    .describe("The order number the shopper gave, e.g. 11111."),
  reason: z
    .string()
    .trim()
    .min(3)
    .max(500)
    .describe("Why the shopper is returning the order, in their words."),
});

async function returnOrderStep({ orderId, reason }: z.infer<typeof returnOrderInput>) {
  "use step";
  return runApiTool(async () => {
    const order = await getOrder(orderId);
    const run = await start(returnFlow, [
      {
        orderId: order.id,
        reason,
        items: order.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      },
    ]);
    return {
      ok: true as const,
      runId: run.runId,
      orderId: order.id,
      total: formatPrice(order.total, order.currency),
      items: order.items.map((i) => ({
        name: i.product?.name ?? i.productId,
        quantity: i.quantity,
      })),
    };
  });
}

export const returnOrder = tool({
  description:
    "Return a past order. Needs the order number and the shopper's reason. Looks up the order, then starts the return in the background (customer notification, refund pre-authorization, filing) and confirms at once.",
  inputSchema: returnOrderInput,
  execute: returnOrderStep,
});

export const shoppingTools = {
  searchProducts,
  getAllCategories,
  getProductDetails,
  returnOrder,
};
