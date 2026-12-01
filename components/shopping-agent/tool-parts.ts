import type { ShoppingAgentUIMessage } from "@/lib/workflows/chat-flow";

type Part = ShoppingAgentUIMessage["parts"][number];

export type ShoppingToolPart<Name extends string> = Extract<Part, { type: `tool-${Name}` }>;
