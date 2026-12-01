"use client";

import { CheckCircle2, CircleAlert, PackageOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { ChatNotice, ChatPending } from "@/components/chat/chat-status";
import type { ReturnProgress } from "@/app/api/returns/[runId]/route";
import type { ShoppingToolPart } from "./tool-parts";

const POLL_MS = 3000;

function useReturnProgress(runId: string | null) {
  const [progress, setProgress] = useState<ReturnProgress>({ state: "processing" });

  useEffect(() => {
    if (!runId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const res = await fetch(`/api/returns/${encodeURIComponent(runId)}`, { cache: "no-store" });
        if (res.ok) {
          const next: ReturnProgress = await res.json();
          if (cancelled) return;
          setProgress(next);
          if (next.state !== "processing") return;
        }
      } catch {
        // Keep polling; the return keeps running on the server either way.
      }
      if (!cancelled) timer = setTimeout(poll, POLL_MS);
    };
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [runId]);

  return progress;
}

export function ReturnStatusCard({ part }: { part: ShoppingToolPart<"returnOrder"> }) {
  const output = part.state === "output-available" && part.output.ok ? part.output : null;
  const progress = useReturnProgress(output?.runId ?? null);

  if (part.state === "input-streaming" || part.state === "input-available") {
    return <ChatPending label={part.input?.orderId ? `Looking up order ${part.input.orderId}…` : "Looking up your order…"} />;
  }
  if (part.state === "output-error") {
    return <ChatNotice tone="error">We couldn’t start this return. Nothing was filed, so please try again.</ChatNotice>;
  }
  if (part.state !== "output-available") return null;
  if (!part.output.ok) return <ChatNotice tone="error">{part.output.error}</ChatNotice>;
  if (!output) return null;

  return (
    <article aria-label={`Return for order ${output.orderId}`} className="w-full rounded-lg border border-border bg-card p-3 text-sm">
      <div className="flex items-center gap-2 font-semibold">
        <PackageOpen className="size-4" aria-hidden="true" />
        Return filed for order {output.orderId}
      </div>
      <ul className="mt-2 space-y-0.5 text-muted-foreground">
        {output.items.map((item) => (
          <li key={item.name}>
            {item.quantity} × {item.name}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-muted-foreground">Order total {output.total}</p>
      <div className="mt-3 border-t border-border pt-3" aria-live="polite">
        {progress.state === "processing" && <Shimmer as="span">Notifying you and authorizing your refund…</Shimmer>}
        {progress.state === "filed" && (
          <p className="flex items-center gap-1.5">
            <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
            Return confirmed. Reference {progress.returnId}
          </p>
        )}
        {progress.state === "failed" && (
          <p className="flex items-center gap-1.5 text-destructive">
            <CircleAlert className="size-4" aria-hidden="true" />
            We couldn’t finish processing this return. Please contact support with order {output.orderId}.
          </p>
        )}
      </div>
    </article>
  );
}
