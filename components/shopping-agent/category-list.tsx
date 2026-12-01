import Link from "next/link";
import { ChatNotice, ChatPending } from "@/components/chat/chat-status";
import type { ShoppingToolPart } from "./tool-parts";

export function CategoryList({ part }: { part: ShoppingToolPart<"getAllCategories"> }) {
  if (part.state === "input-streaming" || part.state === "input-available") {
    return <ChatPending label="Checking categories…" />;
  }
  if (part.state === "output-error") {
    return <ChatNotice tone="error">We couldn’t load the categories right now.</ChatNotice>;
  }
  if (part.state !== "output-available") return null;

  const output = part.output;
  if (!output.ok) return <ChatNotice tone="error">{output.error}</ChatNotice>;
  if (output.categories.length === 0) return <ChatNotice>The store has no categories yet.</ChatNotice>;

  return (
    <nav aria-label="Product categories" className="w-full">
      <ul className="flex flex-wrap gap-1.5">
        {output.categories.map((category) => (
          <li key={category.slug}>
            <Link
              href={`/search?category=${encodeURIComponent(category.slug)}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs transition-colors hover:border-foreground/20"
            >
              {category.name}
              <span className="text-muted-foreground">{category.productCount}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
