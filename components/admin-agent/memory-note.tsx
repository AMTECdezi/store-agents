import { BookmarkCheck } from "lucide-react";
import { ChatNotice, ChatPending } from "@/components/chat/chat-status";
import type { AdminToolPart } from "./tool-parts";

export function MemoryNote({ part }: { part: AdminToolPart<"saveMemory"> }) {
  if (part.state === "input-streaming" || part.state === "input-available") {
    return <ChatPending label="Saving to memory…" />;
  }
  if (part.state === "output-error" || (part.state === "output-available" && !part.output.ok)) {
    return <ChatNotice tone="error">This note couldn’t be saved to memory.</ChatNotice>;
  }
  if (part.state !== "output-available") return null;
  return (
    <ChatNotice>
      <span className="flex items-start gap-2">
        <BookmarkCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>Saved to memory: {part.input.note}</span>
      </span>
    </ChatNotice>
  );
}
