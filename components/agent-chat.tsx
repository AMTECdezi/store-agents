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
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { ChatNotice, ChatPending } from "@/components/chat/chat-status";
import { CategoryList } from "@/components/shopping-agent/category-list";
import { ProductDetailCard } from "@/components/shopping-agent/product-detail-card";
import { ProductResults } from "@/components/shopping-agent/product-results";
import { ReturnStatusCard } from "@/components/shopping-agent/return-status-card";
import { Button } from "@/components/ui/button";
import { useDurableChat } from "@/hooks/use-durable-chat";
import type { ShoppingAgentUIMessage } from "@/lib/workflows/chat-flow";

const SUGGESTIONS = [
  "What categories do you have?",
  "Show me hoodies",
  "I'd like to return order 11111",
];

const subscribeToNothing = () => () => {};

export function AgentChat() {
  const isClient = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  return isClient ? <ShoppingChat /> : null;
}

function ShoppingChat() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error, stop, regenerate, reset } =
    useDurableChat<ShoppingAgentUIMessage>({
      api: "/api/chat",
      storageKey: "ship-it-shop:shopping-chat",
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
      <Conversation className="flex-1" aria-label="Shopping assistant conversation">
        <ConversationContent className="gap-4 px-3">
          {messages.length === 0 ? (
            <ConversationEmptyState>
              <div className="space-y-1">
                <h2 className="text-sm font-medium">Hi! I’m the Ship It Shop assistant.</h2>
                <p className="text-sm text-muted-foreground">
                  I can find products, explain the details, and help you return an order.
                </p>
              </div>
              <Suggestions className="justify-center">
                {SUGGESTIONS.map((s) => (
                  <Suggestion key={s} suggestion={s} onClick={send} />
                ))}
              </Suggestions>
            </ConversationEmptyState>
          ) : (
            messages.map((message) => (
              <Message key={message.id} from={message.role}>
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
                    case "tool-searchProducts":
                      return <ProductResults key={key} part={part} />;
                    case "tool-getProductDetails":
                      return <ProductDetailCard key={key} part={part} />;
                    case "tool-getAllCategories":
                      return <CategoryList key={key} part={part} />;
                    case "tool-returnOrder":
                      return <ReturnStatusCard key={key} part={part} />;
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
              <span>The assistant couldn’t reply. </span>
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
              placeholder="Ask about products or a return"
              aria-label="Message the shopping assistant"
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
