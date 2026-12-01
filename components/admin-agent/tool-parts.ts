import type { AdminAgentUIMessage } from "@/lib/workflows/admin-chat-flow";

type Part = AdminAgentUIMessage["parts"][number];

export type AdminToolPart<Name extends string> = Extract<Part, { type: `tool-${Name}` }>;
