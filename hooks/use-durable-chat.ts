"use client";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import type { UIMessage } from "ai";
import { useEffect, useMemo, useState } from "react";

interface StoredChat<M extends UIMessage> {
  messages: M[];
  runId: string | null;
}

function load<M extends UIMessage>(key: string): StoredChat<M> {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && "messages" in parsed && Array.isArray(parsed.messages)) {
      const runId = "runId" in parsed && typeof parsed.runId === "string" ? parsed.runId : null;
      return { messages: parsed.messages, runId };
    }
  } catch {
    // Storage is unavailable or holds something unreadable: start fresh.
  }
  return { messages: [], runId: null };
}

function save<M extends UIMessage>(key: string, chat: StoredChat<M>) {
  try {
    window.localStorage.setItem(key, JSON.stringify(chat));
  } catch {
    // Quota or privacy mode: the chat still works, it just won't survive a refresh.
  }
}

/**
 * useChat wired to a durable chat workflow. The conversation and the id of the
 * run that is still streaming are kept in localStorage, so a refresh or a
 * dropped connection re-attaches to the same run instead of starting over.
 * Must only render on the client.
 */
export function useDurableChat<M extends UIMessage>({ api, storageKey }: { api: string; storageKey: string }) {
  const [initial] = useState(() => load<M>(storageKey));
  const [runId, setRunId] = useState(initial.runId);

  const transport = useMemo(
    () =>
      new WorkflowChatTransport<M>({
        api,
        maxConsecutiveErrors: 5,
        onChatSendMessage: (response) => setRunId(response.headers.get("x-workflow-run-id")),
        onChatEnd: () => setRunId(null),
        prepareReconnectToStreamRequest: ({ api: _defaultApi, ...rest }) => {
          const activeRunId = load<M>(storageKey).runId;
          if (!activeRunId) throw new Error("No conversation is in progress.");
          return { ...rest, api: `${api}/${encodeURIComponent(activeRunId)}/stream` };
        },
      }),
    [api, storageKey],
  );

  const chat = useChat<M>({
    id: storageKey,
    messages: initial.messages,
    transport,
    resume: initial.runId !== null,
  });

  const { messages, status } = chat;
  useEffect(() => {
    const inFlight = status === "submitted" || status === "streaming";
    const last = messages.at(-1);
    // The reply that is still streaming is rebuilt from the run on resume,
    // so storing it too would show it twice.
    const settled = inFlight && last?.role === "assistant" ? messages.slice(0, -1) : messages;
    save(storageKey, { messages: settled, runId });
  }, [messages, status, runId, storageKey]);

  const reset = () => {
    void chat.stop();
    chat.setMessages([]);
    setRunId(null);
  };

  return { ...chat, reset };
}
