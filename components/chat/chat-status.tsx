import { Shimmer } from "@/components/ai-elements/shimmer";

export function ChatPending({ label }: { label: string }) {
  return (
    <div role="status" className="rounded-lg border border-border bg-card px-3 py-2.5 text-sm">
      <Shimmer as="span">{label}</Shimmer>
    </div>
  );
}

export function ChatNotice({ tone = "muted", children }: { tone?: "muted" | "error"; children: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={
        tone === "error"
          ? "rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
          : "rounded-lg border border-border bg-card px-3 py-2.5 text-sm text-muted-foreground"
      }
    >
      {children}
    </div>
  );
}
