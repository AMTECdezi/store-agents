"use client";

import { RotateCcw } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputButton,
  PromptInputFooter,
  type PromptInputMessage,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Suggestion } from "@/components/ai-elements/suggestion";
import {
  InventoryStockCard,
  ReturnsHistoryCard,
  SalesAnalyticsCard,
  SupportTicketsCard,
} from "@/components/admin-agent/back-office-cards";
import { MemoryNote } from "@/components/admin-agent/memory-note";
import { SandboxTerminal } from "@/components/admin-agent/sandbox-terminal";
import { ChatNotice, ChatPending } from "@/components/chat/chat-status";
import { CategoryList } from "@/components/shopping-agent/category-list";
import { ProductResults } from "@/components/shopping-agent/product-results";
import { Button } from "@/components/ui/button";
import { useDurableChat } from "@/hooks/use-durable-chat";
import type { AdminAgentUIMessage } from "@/lib/workflows/admin-chat-flow";

const SUGGESTIONS = [
  "Which products have the highest return rate this month?",
  "Which top sellers are running low on stock?",
  "Summarize open urgent and high-priority tickets",
  "How did revenue in the last 7 days compare with the 7 days before?",
];

const subscribeToNothing = () => () => {};

export function AdminAgentChat() {
  const isClient = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  return isClient ? <AdminChat /> : null;
}

function AdminChat() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error, stop, regenerate, reset } =
    useDurableChat<AdminAgentUIMessage>({
      api: "/api/admin/chat",
      storageKey: "ship-it-shop:admin-chat",
    });

  const busy = status === "submitted" || status === "streaming";
  const last = messages.at(-1);
  const waitingForReply =
    status === "submitted" ||
    (status === "streaming" && (last?.role !== "assistant" || last.parts.every((p) => p.type === "step-start")));

  const send = (text: string) => {
    if (!text.trim() || busy) return;
    void sendMessage({ text: text.trim() });
    setInput("");
  };

  const handleSubmit = (message: PromptInputMessage) => send(message.text);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="flex-1" aria-label="Store admin conversation">
        <ConversationContent className="gap-4 px-3 sm:px-4">
          {messages.length === 0 ? (
            <ConversationEmptyState>
              <div className="space-y-1">
                <h2 className="text-sm font-medium">Ask about store operations</h2>
                <p className="text-sm text-muted-foreground">
                  I read support tickets, returns, inventory and sales, run the numbers in a sandbox, and remember your
                  preferences between conversations. I can’t change store data.
                </p>
              </div>
              <div className="flex max-w-xl flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <Suggestion key={s} suggestion={s} onClick={send} className="h-auto whitespace-normal py-1.5" />
                ))}
              </div>
            </ConversationEmptyState>
          ) : (
            messages.map((message) => (
              <Message key={message.id} from={message.role} className="max-w-full">
                {message.parts.map((part, index) => {
                  const key = `${message.id}-${index}`;
                  switch (part.type) {
                    case "text":
                      return (
                        <MessageContent key={key}>
                          {message.role === "assistant" ? (
                            <MessageResponse>{part.text}</MessageResponse>
                          ) : (
                            <p className="whitespace-pre-wrap">{part.text}</p>
                          )}
                        </MessageContent>
                      );
                    case "tool-getSupportTickets":
                      return <SupportTicketsCard key={key} part={part} />;
                    case "tool-getReturnsHistory":
                      return <ReturnsHistoryCard key={key} part={part} />;
                    case "tool-getInventoryStock":
                      return <InventoryStockCard key={key} part={part} />;
                    case "tool-getSalesAnalytics":
                      return <SalesAnalyticsCard key={key} part={part} />;
                    case "tool-bash":
                      return <SandboxTerminal key={key} part={part} />;
                    case "tool-saveMemory":
                      return <MemoryNote key={key} part={part} />;
                    case "tool-searchProducts":
                      return <ProductResults key={key} part={part} />;
                    case "tool-getAllCategories":
                      return <CategoryList key={key} part={part} />;
                    default:
                      return null;
                  }
                })}
              </Message>
            ))
          )}
          {waitingForReply && <ChatPending label="Thinking…" />}
          {error && (
            <ChatNotice tone="error">
              <span>The admin agent couldn’t reply. </span>
              <Button variant="link" size="sm" className="h-auto p-0 text-destructive underline" onClick={() => regenerate()}>
                Try again
              </Button>
            </ChatNotice>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="border-t p-3">
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea
              value={input}
              onChange={(e) => setInput(e.currentTarget.value)}
              placeholder="Ask about tickets, returns, inventory or sales"
              aria-label="Message the admin agent"
            />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              {messages.length > 0 && (
                <PromptInputButton onClick={reset} aria-label="Start a new conversation" disabled={busy}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  <span>New chat</span>
                </PromptInputButton>
              )}
            </PromptInputTools>
            <PromptInputSubmit status={status} onStop={stop} disabled={!busy && !input.trim()} />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
