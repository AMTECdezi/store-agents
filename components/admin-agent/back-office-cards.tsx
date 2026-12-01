import { ChatNotice, ChatPending } from "@/components/chat/chat-status";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { AdminToolPart } from "./tool-parts";

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const formatDate = (iso: string | null) => (iso ? dateFormat.format(new Date(iso)) : "—");
const formatWindow = ({ from, to }: { from: string; to: string }) => `${formatDate(from)} – ${formatDate(to)}`;

type BackOfficePart =
  | AdminToolPart<"getSupportTickets">
  | AdminToolPart<"getReturnsHistory">
  | AdminToolPart<"getInventoryStock">
  | AdminToolPart<"getSalesAnalytics">;

/**
 * Shared loading and failure states for back-office lookups. Returns the
 * successful output, or the element to render instead.
 */
type SuccessOutput<P> = P extends { state: "output-available"; output: infer O } ? Extract<O, { ok: true }> : never;

function settle<P extends BackOfficePart>(
  part: P,
  pendingLabel: string,
): { output: SuccessOutput<P>; element?: never } | { output?: never; element: React.ReactNode } {
  if (part.state === "input-streaming" || part.state === "input-available") {
    return { element: <ChatPending label={pendingLabel} /> };
  }
  if (part.state === "output-error") {
    return { element: <ChatNotice tone="error">The back-office service didn’t respond after several tries.</ChatNotice> };
  }
  if (part.state !== "output-available") return { element: null };
  const output = part.output;
  if (!output.ok) return { element: <ChatNotice tone="error">{output.error}</ChatNotice> };
  return { output: output as SuccessOutput<P> };
}

function DataCard({ title, summary, children }: { title: string; summary: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="w-full overflow-hidden rounded-lg border border-border bg-card">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-border px-3 py-2">
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-xs text-muted-foreground">{summary}</p>
      </header>
      <div className="max-h-80 overflow-y-auto">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-3 py-4 text-sm text-muted-foreground">{children}</p>;
}

const tone = {
  good: "border-transparent bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  warn: "border-transparent bg-amber-500/10 text-amber-700 dark:text-amber-400",
  bad: "border-transparent bg-destructive/10 text-destructive",
  muted: "border-transparent bg-muted text-muted-foreground",
};

function Pill({ value, kind = "muted" }: { value: string; kind?: keyof typeof tone }) {
  return (
    <Badge variant="outline" className={cn("capitalize", tone[kind])}>
      {value.replace(/_/g, " ")}
    </Badge>
  );
}

export function SupportTicketsCard({ part }: { part: AdminToolPart<"getSupportTickets"> }) {
  const { output, element } = settle(part, "Reading support tickets…");
  if (!output) return element;
  const priorityKind = { urgent: "bad", high: "warn", normal: "muted", low: "muted" } as const;
  return (
    <DataCard
      title="Support tickets"
      summary={`${output.count} ticket${output.count === 1 ? "" : "s"} · ${formatWindow(output.window)}`}
    >
      {output.tickets.length === 0 ? (
        <Empty>No tickets match these filters.</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ticket</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Assignee</TableHead>
              <TableHead>Opened</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {output.tickets.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="max-w-64 whitespace-normal">
                  <span className="block font-medium">{t.subject}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t.id} · {t.category.replace(/_/g, " ")}
                    {t.relatedOrderId ? ` · order ${t.relatedOrderId}` : ""}
                  </span>
                </TableCell>
                <TableCell><Pill value={t.status} kind={t.status === "open" ? "warn" : "muted"} /></TableCell>
                <TableCell><Pill value={t.priority} kind={priorityKind[t.priority]} /></TableCell>
                <TableCell>{t.assignee ?? <span className="text-muted-foreground">Unassigned</span>}</TableCell>
                <TableCell>{formatDate(t.createdAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {output.truncated && <Empty>Showing the first {output.tickets.length}. The agent computes over all of them.</Empty>}
    </DataCard>
  );
}

export function ReturnsHistoryCard({ part }: { part: AdminToolPart<"getReturnsHistory"> }) {
  const { output, element } = settle(part, "Reading returns history…");
  if (!output) return element;
  const decisionKind = { approved: "good", rejected: "bad", needs_info: "warn" } as const;
  return (
    <DataCard
      title="Returns"
      summary={`${output.count} return${output.count === 1 ? "" : "s"} · ${formatWindow(output.window)}`}
    >
      {output.returns.length === 0 ? (
        <Empty>No returns match these filters.</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Return</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Decision</TableHead>
              <TableHead className="text-right">Refund</TableHead>
              <TableHead>Requested</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {output.returns.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="max-w-64 whitespace-normal">
                  <span className="block font-medium">Order {r.orderId}</span>
                  <span className="block text-xs text-muted-foreground">
                    {r.reason} · {r.items.map((i) => `${i.quantity}× ${i.productId}`).join(", ")}
                  </span>
                </TableCell>
                <TableCell><Pill value={r.status} /></TableCell>
                <TableCell>
                  {r.decision ? <Pill value={r.decision} kind={decisionKind[r.decision]} /> : <span className="text-muted-foreground">Pending</span>}
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.refund ?? "—"}</TableCell>
                <TableCell>{formatDate(r.createdAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {output.truncated && <Empty>Showing the first {output.returns.length}. The agent computes over all of them.</Empty>}
    </DataCard>
  );
}

export function InventoryStockCard({ part }: { part: AdminToolPart<"getInventoryStock"> }) {
  const { output, element } = settle(part, "Checking inventory…");
  if (!output) return element;
  const { page, totalPages, total } = output.pagination;
  return (
    <DataCard
      title="Inventory"
      summary={`${total} product${total === 1 ? "" : "s"}${totalPages > 1 ? ` · page ${page} of ${totalPages}` : ""}`}
    >
      {output.items.length === 0 ? (
        <Empty>No products match these filters.</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead className="text-right">Units</TableHead>
              <TableHead>Availability</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {output.items.map((item) => (
              <TableRow key={item.productId}>
                <TableCell className="max-w-64 whitespace-normal">
                  <span className="block font-medium">{item.name}</span>
                  <span className="block text-xs text-muted-foreground">{item.category}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{item.stock}</TableCell>
                <TableCell>
                  {!item.inStock ? (
                    <Pill value="Sold out" kind="bad" />
                  ) : item.lowStock ? (
                    <Pill value="Low stock" kind="warn" />
                  ) : (
                    <Pill value="In stock" kind="good" />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </DataCard>
  );
}

export function SalesAnalyticsCard({ part }: { part: AdminToolPart<"getSalesAnalytics"> }) {
  const { output, element } = settle(part, "Reading sales…");
  if (!output) return element;
  const stats = [
    { label: "Revenue", value: output.totals.revenue },
    { label: "Units sold", value: output.totals.unitsSold.toLocaleString("en-US") },
    { label: "Orders", value: output.totals.orders.toLocaleString("en-US") },
  ];
  return (
    <DataCard title="Sales" summary={`${formatWindow(output.window)} · ${output.window.days} days`}>
      <dl className="grid grid-cols-3 gap-px border-b border-border bg-border">
        {stats.map((s) => (
          <div key={s.label} className="bg-card px-3 py-2">
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="text-base font-semibold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
      {output.products.length === 0 ? (
        <Empty>No sales in this window.</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead className="text-right">Units</TableHead>
              <TableHead className="text-right">Revenue</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {output.products.map((row) => (
              <TableRow key={row.productId}>
                <TableCell className="max-w-64 whitespace-normal">
                  <span className="block font-medium">{row.name}</span>
                  <span className="block text-xs text-muted-foreground">{row.orders} orders · {row.category}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{row.unitsSold}</TableCell>
                <TableCell className="text-right tabular-nums">{row.revenue}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </DataCard>
  );
}
