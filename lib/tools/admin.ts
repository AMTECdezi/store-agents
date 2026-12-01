import { tool } from "ai";
import { z } from "zod";
import {
  getBackOfficeReturns,
  getBackOfficeSales,
  getBackOfficeStock,
  getBackOfficeSupportTickets,
} from "@/lib/api";
import { getAdminSandbox, MEMORY_FILE, SANDBOX_ROOT, writeSandboxJson } from "@/lib/admin-sandbox";
import { formatPrice } from "@/lib/format";
import { redactSecrets } from "@/lib/redact";
import { getAllCategories, searchProducts } from "./catalog";
import { runApiTool } from "./run-tool";

const ROWS_IN_REPLY = 60;

const dateInput = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/, "Use YYYY-MM-DD or an ISO 8601 datetime.");

const limitInput = z.number().int().min(1).max(500);

const money = (cents: number | null | undefined, currency = "USD") =>
  typeof cents === "number" ? formatPrice(cents, currency) : null;

/**
 * Copies the full API result into the admin sandbox so bash can compute over
 * exact data. A sandbox outage must not hide the data itself, so failure
 * here only drops the file reference.
 */
async function saveForSandbox(tool: string, toolCallId: string, value: unknown): Promise<string | null> {
  const file = `data/${tool}-${toolCallId.replace(/[^A-Za-z0-9_-]/g, "")}.json`;
  try {
    await writeSandboxJson(file, redactSecrets(value));
    return file;
  } catch (err) {
    console.error(`[admin] could not save ${file} to the sandbox:`, err);
    return null;
  }
}

const supportTicketsInput = z.object({
  from: dateInput.optional().describe("Start of the window. Defaults to 30 days before 'to'."),
  to: dateInput.optional().describe("End of the window. Defaults to now."),
  status: z.enum(["open", "pending", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  category: z
    .enum(["shipping", "returns", "product_quality", "sizing", "billing", "payment", "account", "other"])
    .optional(),
  assignee: z
    .string()
    .trim()
    .regex(/^[a-z0-9._-]{1,40}$/i)
    .optional()
    .describe("Staff username, e.g. 'alex'. Unassigned tickets are excluded when set."),
  limit: limitInput.optional().describe("Max tickets, 1-500. Defaults to 25."),
});

async function getSupportTicketsStep(input: z.infer<typeof supportTicketsInput>, toolCallId: string) {
  "use step";
  return runApiTool(async () => {
    const { data, meta } = await getBackOfficeSupportTickets(input);
    return {
      ok: true as const,
      filters: input,
      window: { from: meta.from, to: meta.to },
      count: meta.count,
      dataFile: await saveForSandbox("support-tickets", toolCallId, { meta, data }),
      truncated: data.length > ROWS_IN_REPLY,
      tickets: data.slice(0, ROWS_IN_REPLY).map((t) => ({
        id: t.id,
        subject: t.subject,
        status: t.status,
        priority: t.priority,
        category: t.category,
        assignee: t.assignee,
        relatedOrderId: t.relatedOrderId,
        relatedReturnId: t.relatedReturnId,
        preview: t.messagePreview,
        createdAt: t.createdAt,
        lastMessageAt: t.lastMessageAt,
      })),
    };
  });
}

export const getSupportTickets = tool({
  description:
    "Read support tickets in a date window, filtered by status, priority, category or assignee. Read-only.",
  inputSchema: supportTicketsInput,
  execute: (input, { toolCallId }) => getSupportTicketsStep(input, toolCallId),
});

const returnsInput = z.object({
  from: dateInput.optional().describe("Start of the window. Defaults to 30 days before 'to'."),
  to: dateInput.optional().describe("End of the window. Defaults to now."),
  status: z.enum(["pending", "processing", "completed"]).optional(),
  decision: z.enum(["approved", "rejected", "needs_info"]).optional(),
  limit: limitInput.optional().describe("Max returns, 1-500. Defaults to 25."),
});

async function getReturnsHistoryStep(input: z.infer<typeof returnsInput>, toolCallId: string) {
  "use step";
  return runApiTool(async () => {
    const { data, meta } = await getBackOfficeReturns(input);
    return {
      ok: true as const,
      filters: input,
      window: { from: meta.from, to: meta.to },
      count: meta.count,
      dataFile: await saveForSandbox("returns", toolCallId, { meta, data }),
      truncated: data.length > ROWS_IN_REPLY,
      returns: data.slice(0, ROWS_IN_REPLY).map((r) => ({
        id: r.id,
        orderId: r.orderId,
        items: r.items,
        reason: r.reason,
        status: r.status,
        decision: r.decision,
        refund: money(r.refundAmount),
        orderTotal: money(r.order?.total),
        orderStatus: r.order?.status ?? null,
        notes: r.notes,
        createdAt: r.createdAt,
        processedAt: r.processedAt,
      })),
    };
  });
}

export const getReturnsHistory = tool({
  description:
    "Read return requests in a date window with their order, decision and refund amount. Filter by status or decision. Read-only.",
  inputSchema: returnsInput,
  execute: (input, { toolCallId }) => getReturnsHistoryStep(input, toolCallId),
});

const stockInput = z.object({
  productIds: z
    .array(z.string().trim().regex(/^[a-z0-9_-]{1,100}$/i))
    .max(50)
    .optional()
    .describe("Product ids (e.g. 'hoodie_001') from searchProducts. Omit for all products."),
  lowStock: z.boolean().optional().describe("true: only products with 1-5 units. false: exclude them."),
  inStock: z.boolean().optional().describe("true: only products with stock. false: only sold-out products."),
  page: z.number().int().min(1).max(100).optional(),
  limit: z.number().int().min(1).max(200).optional().describe("Rows per page, 1-200. Defaults to 50."),
});

async function getInventoryStockStep(input: z.infer<typeof stockInput>, toolCallId: string) {
  "use step";
  return runApiTool(async () => {
    const { data, meta } = await getBackOfficeStock(input);
    return {
      ok: true as const,
      filters: input,
      pagination: meta.pagination,
      dataFile: await saveForSandbox("inventory", toolCallId, { meta, data }),
      items: data.map((s) => ({
        productId: s.productId,
        name: s.product.name,
        slug: s.product.slug,
        category: s.product.category,
        stock: s.stock,
        inStock: s.inStock,
        lowStock: s.lowStock,
        updatedAt: s.updatedAt,
      })),
    };
  });
}

export const getInventoryStock = tool({
  description:
    "Read current stock levels, optionally for specific products or only low-stock or sold-out items. Paginated: check pagination.hasNextPage. Read-only.",
  inputSchema: stockInput,
  execute: (input, { toolCallId }) => getInventoryStockStep(input, toolCallId),
});

const salesInput = z.object({
  from: dateInput.optional().describe("Start of the window. Defaults to 30 days before 'to'."),
  to: dateInput.optional().describe("End of the window. Defaults to now."),
  productId: z
    .string()
    .trim()
    .regex(/^[a-z0-9_-]{1,100}$/i)
    .optional()
    .describe("Limit to one product id from searchProducts."),
});

async function getSalesAnalyticsStep(input: z.infer<typeof salesInput>, toolCallId: string) {
  "use step";
  return runApiTool(async () => {
    const { data, meta } = await getBackOfficeSales(input);
    return {
      ok: true as const,
      filters: input,
      window: { from: meta.from, to: meta.to, days: meta.days },
      totals: {
        unitsSold: meta.totals.unitsSold,
        orders: meta.totals.ordersCount,
        revenue: money(meta.totals.revenue, meta.currency),
      },
      dataFile: await saveForSandbox("sales", toolCallId, { meta, data }),
      products: data.map((row) => ({
        productId: row.productId,
        name: row.product.name,
        category: row.product.category,
        unitsSold: row.unitsSold,
        orders: row.ordersCount,
        revenue: money(row.revenue, row.currency),
      })),
    };
  });
}

export const getSalesAnalytics = tool({
  description:
    "Read units sold, order counts and revenue per product for a date window, with totals. Optionally for one product. Read-only.",
  inputSchema: salesInput,
  execute: (input, { toolCallId }) => getSalesAnalyticsStep(input, toolCallId),
});

const OUTPUT_LIMIT = 8_000;

const tail = (text: string) =>
  text.length > OUTPUT_LIMIT ? `…(${text.length - OUTPUT_LIMIT} earlier characters cut)\n${text.slice(-OUTPUT_LIMIT)}` : text;

const bashInput = z.object({
  command: z.string().min(1).max(8_000).describe("A bash command or script. Runs in /vercel/sandbox."),
});

async function bashStep({ command }: z.infer<typeof bashInput>) {
  "use step";
  const sandbox = await getAdminSandbox();
  const result = await sandbox.runCommand({
    cmd: "bash",
    args: ["-lc", command],
    cwd: SANDBOX_ROOT,
    timeoutMs: 120_000,
  });
  const [stdout, stderr] = await Promise.all([result.stdout(), result.stderr()]);
  return redactSecrets({
    exitCode: result.exitCode,
    stdout: tail(stdout),
    stderr: tail(stderr),
  });
}

export const bash = tool({
  description:
    "Run a bash command in the admin's isolated, persistent Vercel Sandbox (working directory /vercel/sandbox, Python 3 with the standard library, no network). Use it for every count, sum, rate, ranking or join. Back-office tool results name a dataFile (relative to /vercel/sandbox) holding the raw store API response as {\"meta\": {...}, \"data\": [rows]}. Returns rows have productId only inside items[]; sales and stock rows nest names under product. Money there is integer cents.",
  inputSchema: bashInput,
  execute: bashStep,
});

const memoryInput = z.object({
  note: z
    .string()
    .trim()
    .min(3)
    .max(300)
    .describe("One self-contained sentence worth remembering in later conversations."),
});

async function saveMemoryStep({ note }: z.infer<typeof memoryInput>) {
  "use step";
  const line = `- ${new Date().toISOString().slice(0, 10)}: ${redactSecrets(note.replace(/\s+/g, " "))}`;
  const sandbox = await getAdminSandbox();
  const result = await sandbox.runCommand({
    cmd: "bash",
    args: ["-c", 'grep -qxF -- "$1" "$2" 2>/dev/null || printf "%s\\n" "$1" >> "$2"', "save-memory", line, MEMORY_FILE],
    cwd: SANDBOX_ROOT,
  });
  if (result.exitCode !== 0) {
    return { ok: false as const, error: "The memory file could not be updated." };
  }
  return { ok: true as const, saved: line };
}

export const saveMemory = tool({
  description:
    "Save a preference, correction or piece of business context to the admin's memory file so it applies in future conversations.",
  inputSchema: memoryInput,
  execute: saveMemoryStep,
});

export const adminTools = {
  searchProducts,
  getAllCategories,
  getSupportTickets,
  getReturnsHistory,
  getInventoryStock,
  getSalesAnalytics,
  bash,
  saveMemory,
};
