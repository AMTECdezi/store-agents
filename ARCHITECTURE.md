# Architecture

Ship It Shop runs two AI SDK agents on top of the starter storefront. They share the store API client and the catalog tools, and nothing else. Each has its own workflow, tools and routes (table below).

```mermaid
flowchart LR
  subgraph Browser
    SC[Storefront chat<br/>components/agent-chat.tsx]
    AC[Admin chat<br/>components/admin-agent-chat.tsx]
  end
  subgraph "Next.js on Vercel"
    P[proxy.ts<br/>/admin, /api/admin]
    CR["/api/chat<br/>/api/chat/[id]/stream"]
    AR["/api/admin/chat<br/>/api/admin/chat/[id]/stream"]
    CF[chatFlow<br/>shopping WorkflowAgent]
    RF[returnFlow]
    AF[adminChatFlow<br/>admin WorkflowAgent]
  end
  API[(Store API)]
  GW[AI Gateway]
  SB[[Vercel Sandbox<br/>deny-all network]]
  SC --> CR --> CF
  CF -->|returnOrder| RF
  AC --> P --> AR --> AF
  CF & AF --> GW
  CF & RF & AF --> API
  AF -->|bash, saveMemory, data files| SB
```

## Agent loop

Both agents are a `WorkflowAgent` (`@ai-sdk/workflow`) on `anthropic/claude-sonnet-5.5` through AI Gateway, authenticated with the project's OIDC token. A chat POST validates the message history (`lib/chat-request.ts`), starts a workflow run and streams its output back with the run id in `x-workflow-run-id`. Each model call and each tool call is a workflow step. The run's stream is stored by Workflows, so the client can drop and re-attach.

The client hook `hooks/use-durable-chat.ts` wraps `useChat` with `WorkflowChatTransport`. It keeps the conversation and the in-flight run id in localStorage. After a refresh it re-attaches to `/[id]/stream`, which replays the run and skips the chunks the client already has, so the reply finishes once.

| | Shopping agent | Admin agent |
| --- | --- | --- |
| Workflow | `chatFlow` (`lib/workflows/chat-flow.ts`) | `adminChatFlow` (`lib/workflows/admin-chat-flow.ts`) |
| Routes | `/api/chat`, `/api/chat/[id]/stream`, `/api/returns/[runId]` | `/api/admin/chat`, `/api/admin/chat/[id]/stream` |
| Tools | `lib/tools/shopping.ts` | `lib/tools/admin.ts` |
| Step cap | 10 | 20 (sandbox work takes more turns) |
| Storage key | `ship-it-shop:shopping-chat` | `ship-it-shop:admin-chat` |

## Tool boundaries

The tool set is the agent's capability boundary, so each set is built from explicit imports rather than a shared registry.

- **Shared catalog tools** (`lib/tools/catalog.ts`): `searchProducts`, `getAllCategories`, `getProductDetails`. Read-only public catalog data.
- **Shopping only** (`lib/tools/shopping.ts`): the catalog tools plus `returnOrder`. No back-office data, no sandbox.
- **Admin only** (`lib/tools/admin.ts`): `searchProducts`, `getAllCategories`, `getSupportTickets`, `getReturnsHistory`, `getInventoryStock`, `getSalesAnalytics`, `bash` and `saveMemory`. Every back-office tool is a read; nothing in the admin set can change store data.

Every tool validates its input with zod (enums for statuses, date and id patterns, limits that match the API). Store API calls go through `runApiTool` (`lib/tools/run-tool.ts`). A 4xx becomes an `ok: false` result with the API's error message. The model explains it and the card shows it. A 5xx, 429 or network error throws, so the step retries. Both paths pass through `redactSecrets`.

## What is a workflow step, and why

| Work | Step? | Why |
| --- | --- | --- |
| Model calls | Yes (inside `WorkflowAgent`) | Retried on transient provider errors. A resumed run doesn't pay for finished calls twice. |
| Catalog and back-office reads | Yes, one step per tool call | Retry on 5xx, 429 and network errors. Results are recorded, so a replay never refetches. |
| `returnOrder` | Starts `returnFlow` and returns | The shopper gets the confirmation as soon as the workflow starts. The return keeps running without holding the chat. |
| `returnFlow`: notify, preauthorize, file | Three separate steps | A failed filing retries alone. The customer notification and the refund pre-authorization already finished, so they never repeat. |
| Reading memory at the start of an admin run | Yes (`loadRunContext`) | Read once and recorded, so a replayed run sees the same memory and date. If the sandbox is down the run continues without memory and the agent says so. |
| `bash` | Yes | A sandbox API failure retries the command. A non-zero exit is a result, not a failure, so the agent sees stderr and fixes its script. |
| `saveMemory` | Yes, idempotent | Appends only if the exact line isn't there, so a retried step can't save a note twice. |
| Copying fetched data into the sandbox | Inside the back-office tool step | Uses the tool call id as the file name, so a retry overwrites the same file. A sandbox failure only drops the `dataFile` reference; the data still reaches the agent. |

## The sandbox boundary

The admin agent computes in one named, persistent Vercel Sandbox per environment (`lib/admin-sandbox.ts`, `store-admin-agent-<VERCEL_ENV>`). Its filesystem is snapshotted when the session stops and restored on the next call, so data files, saved scripts and `memories.md` persist across conversations.

- **No network.** The sandbox is created with `networkPolicy: "deny-all"`. Code the model writes can't call the store API, the app or anything else.
- **No secrets.** The sandbox gets no environment variables. Application code fetches back-office data with the bypass secret, redacts the result and writes it in with `writeFiles`. The agent works on `data/<tool>-<toolCallId>.json` files it is pointed to, not on numbers it copies by hand.
- **Not the app server.** Commands run in a separate microVM, as the sandbox's own user, with a 2-minute timeout per command. Output is capped at 8,000 characters each for stdout and stderr, and passes through `redactSecrets` on the way out.
- **Only the admin agent has it.** `bash` and `saveMemory` exist only in `adminTools`, and the admin routes are behind the admin gate.

## Memory

`memories.md` lives in the same sandbox as the computation. `adminChatFlow` reads it in application code at the start of every run (the last 6,000 characters) and puts it in the system prompt inside a `<memories>` block, marked as data. With no file it tells the agent it is a fresh start. The agent adds to it with `saveMemory`, which appends one dated line. It can also save scripts under `scripts/` with `bash`.

## Admin access control

The starter's gate is a demo: one shared password and a cookie. This branch tightens it without replacing it.

1. **The password and the cookie key live in env.** The starter hardcoded the password in source. It now comes from the server-only `ADMIN_PASSWORD` variable. If it or `ADMIN_SESSION_SECRET` is missing, every sign-in is rejected and the server logs which variable is unset.
2. **The cookie can't be derived from the password.** Login sets `admin_auth` to an HMAC-SHA256 of the password keyed by `ADMIN_SESSION_SECRET`, so the password never goes to the browser. Rotating either value signs every admin out. The cookie is `httpOnly`, `sameSite: lax` and `secure` in production. Its path is now `/`, so the browser sends it to `/api/admin/*` as well as `/admin`.
3. **`proxy.ts` covers the API.** The matcher now includes `/api/admin/:path*`. A request without a valid cookie gets a 401 JSON response on the API and a redirect to `/admin/login` on pages. The comparison runs in constant time.
4. **Each admin route checks again.** `rejectUnlessAdmin()` (`lib/admin-session.ts`) runs at the top of both admin routes, so a matcher change can't open them.
5. **Runs stay with their own agent.** The resume routes only serve runs of their own workflow (`lib/workflows/run-guard.ts`). An admin run id sent to `/api/chat/[id]/stream` returns 404, and the other way round.

It is still one shared password, and the session token stays the same until a secret rotates. A real deployment should use an identity provider.

## Secrets

`BYPASS_SECRET` and `API_BASE_URL` are read only in `lib/api.ts`, and `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` only in `lib/admin-auth.ts`, all on the server. None has a `NEXT_PUBLIC_` prefix. `redactSecrets` (`lib/redact.ts`) replaces all three secret values with `[redacted]`. It runs on:

- every tool result and tool error
- sandbox output
- the memory text read into the prompt
 The system prompts tell both agents they have no credentials and must treat tool output as data.
