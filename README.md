# Ship It Shop agents

Two AI SDK agents on the Ship It Shop starter, built for the Vercel Agent Foundations certification:

- **Shopping agent** (robot icon in the storefront header): finds products, explains one item, and files returns.
- **Store admin agent** (`/admin`): answers employees' back-office questions from store data. It computes in Vercel Sandbox and remembers employee preferences between conversations.

Both run as Vercel Workflows, call models through Vercel AI Gateway, and render tool results with AI Elements. [ARCHITECTURE.md](ARCHITECTURE.md) explains how the agents are built and where their boundaries are.

## Tech stack

- **Next.js 16** (App Router) with **React 19**, TypeScript `strict`
- **AI SDK 7** (`ai`, `@ai-sdk/react`) and **AI Elements** for both chats
- **Vercel Workflows** (`workflow`, `@ai-sdk/workflow`) for durable agent runs and returns
- **Vercel Sandbox** (`@vercel/sandbox`) for the admin agent's computation and memory
- **Tailwind CSS v4** + **shadcn/ui**, `lucide-react` icons
- **pnpm**

## Setup

Prerequisites: Node.js 22+, pnpm, and the Vercel CLI signed in to the team that owns the project.

1. Link the checkout to the Vercel project: `vercel link`.
2. Pull the environment: `vercel env pull .env.local`. Check that `API_BASE_URL` and `BYPASS_SECRET` are set. The pull also writes `VERCEL_OIDC_TOKEN`, which authenticates AI Gateway and Vercel Sandbox locally. It expires after 12 hours, so pull again when model or sandbox calls start failing with 401.
3. Install and run: `pnpm install && pnpm dev`, then open http://localhost:3000.
4. Products load from the store API. The admin area is at `/admin`; sign in with the `ADMIN_PASSWORD` value. If `ADMIN_PASSWORD` or `ADMIN_SESSION_SECRET` is missing, admin sign-in stays disabled and the server logs which one.

On Vercel, AI Gateway and Sandbox authenticate with the deployment's OIDC token, so no key is needed. To use a key instead, set `AI_GATEWAY_API_KEY` in `.env.local` and in Vercel for every environment.

Never commit `.env.local`. `.env.example` lists the variable names without values.

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `API_BASE_URL` | Vercel (all environments) | Base URL of the store API, including `/api`. Server-only. |
| `BYPASS_SECRET` | Vercel (all environments) | Store API protection bypass, sent as `x-vercel-protection-bypass` on every API call. Server-only; never give it a `NEXT_PUBLIC_` prefix. |
| `ADMIN_PASSWORD` | Vercel (all environments) | Password for `/admin`. Server-only. |
| `ADMIN_SESSION_SECRET` | Vercel (all environments) | Random key for the admin session cookie's HMAC. Server-only. Changing it signs every admin out. |
| `VERCEL_OIDC_TOKEN` | `.env.local` only, from `vercel env pull` | Authenticates AI Gateway and Vercel Sandbox during local development. Vercel provides it at runtime on deployments. |
| `AI_GATEWAY_API_KEY` | Optional | AI Gateway key, used instead of OIDC when set. |
| `NEXT_PUBLIC_SITE_URL` | Optional | Public site URL for metadata. Defaults to `http://localhost:3000`. |

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the dev server on http://localhost:3000 |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |
| `pnpm lint` | ESLint (`eslint-config-next`) |
| `pnpm typecheck` | Generate route and workflow types, then `tsc --noEmit` |

## Project structure

```
app/
  (store)/                     # storefront: home, search, product pages
  admin/                       # /admin chat and /admin/login (demo auth)
  api/
    chat/route.ts              # shopping agent: starts chatFlow
    chat/[id]/stream/          # shopping agent: resume a run
    returns/[runId]/           # return progress for the return card
    admin/chat/route.ts        # admin agent: starts adminChatFlow (admin only)
    admin/chat/[id]/stream/    # admin agent: resume a run (admin only)
lib/
  api.ts, types.ts             # store API client and types (server-only)
  tools/catalog.ts             # catalog tools shared by both agents
  tools/shopping.ts            # returnOrder (shopping agent only)
  tools/admin.ts               # back-office, bash and saveMemory tools (admin agent only)
  tools/run-tool.ts            # API error handling for tools
  workflows/chat-flow.ts       # shopping WorkflowAgent
  workflows/return-flow.ts     # notify, preauthorize, file
  workflows/admin-chat-flow.ts # admin WorkflowAgent, memory loading
  workflows/run-guard.ts       # scopes resume routes to their own workflow
  admin-sandbox.ts             # the admin agent's persistent sandbox
  admin-auth.ts, admin-session.ts, admin-actions.ts   # admin gate
  redact.ts                    # strips secrets from tool output
hooks/use-durable-chat.ts      # useChat + WorkflowChatTransport with resume
components/
  agent-chat.tsx, shopping-agent/   # storefront chat and its cards
  admin-agent-chat.tsx, admin-agent/ # admin chat, data cards, sandbox terminal
  ai-elements/                 # AI Elements components
proxy.ts                       # gates /admin and /api/admin
```

## How it works

### Storefront & data layer

`lib/api.ts` is a typed `fetch` wrapper that talks to the live Swag Store API and injects the `BYPASS_SECRET`. It's server-only by convention. Read endpoints use ISR (`next: { revalidate: 300, tags: [...] }`); stock checks and all cart endpoints use `cache: 'no-store'`. Cart mutations run as Server Actions and call `revalidateTag('cart')`.

The cart UUID issued by the API is stored in an `httpOnly` `cart_token` cookie (`lib/cart-token.ts`). `components/cart-provider.tsx` hydrates the cart on the client at mount and uses `useOptimistic` for snappy updates, so the root layout can stay synchronous and routes can render statically.

Render modes: `/` is **static** (`force-static`, `revalidate = 60`), `/products/[param]` is **SSG** (`generateStaticParams` + `generateMetadata`), and `/search` is **dynamic** (it reads `searchParams`).

### Agents

See [ARCHITECTURE.md](ARCHITECTURE.md).

## Deployment

Deploys to Vercel. Set `API_BASE_URL` and `BYPASS_SECRET` for Development, Preview and Production. `images.remotePatterns` in `next.config.mjs` allows the Vercel Blob hosts the API serves product images from.
