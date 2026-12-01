import Image from "next/image";
import Link from "next/link";
import { ChatNotice, ChatPending } from "@/components/chat/chat-status";
import type { ShoppingToolPart } from "./tool-parts";

export function ProductResults({ part }: { part: ShoppingToolPart<"searchProducts"> }) {
  if (part.state === "input-streaming" || part.state === "input-available") {
    const query = part.input?.query;
    const category = part.input?.category;
    return (
      <ChatPending
        label={query ? `Searching for “${query}”…` : category ? `Browsing ${category}…` : "Browsing the catalog…"}
      />
    );
  }
  if (part.state === "output-error") {
    return <ChatNotice tone="error">The catalog didn’t respond. Please try again in a moment.</ChatNotice>;
  }
  if (part.state !== "output-available") return null;

  const output = part.output;
  if (!output.ok) return <ChatNotice tone="error">{output.error}</ChatNotice>;
  if (output.products.length === 0) {
    return (
      <ChatNotice>
        No products matched{output.query ? ` “${output.query}”` : ""}
        {output.category ? ` in ${output.category}` : ""}.
      </ChatNotice>
    );
  }

  return (
    <section aria-label="Product results" className="w-full">
      <ul className="grid grid-cols-2 gap-2">
        {output.products.map((product) => (
          <li key={product.id}>
            <Link
              href={`/products/${product.id}`}
              className="group block h-full overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-foreground/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <div className="relative aspect-square overflow-hidden bg-secondary">
                {product.image && (
                  <Image
                    src={product.image}
                    alt={product.name}
                    fill
                    sizes="(min-width: 768px) 13rem, 45vw"
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                )}
              </div>
              <div className="p-2.5">
                <h3 className="line-clamp-2 text-xs font-medium leading-snug text-foreground">{product.name}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{product.price}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {output.hasMore && (
        <p className="mt-2 text-xs text-muted-foreground">More products are available. Ask to see the next page.</p>
      )}
    </section>
  );
}
