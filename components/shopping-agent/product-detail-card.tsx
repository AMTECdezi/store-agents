"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ChatNotice, ChatPending } from "@/components/chat/chat-status";
import { cn } from "@/lib/utils";
import type { ShoppingToolPart } from "./tool-parts";

type Details = Extract<ShoppingToolPart<"getProductDetails">, { state: "output-available" }>["output"];

function stockLabel(stock: Extract<Details, { ok: true }>["stock"]) {
  if (!stock.inStock || stock.quantity === 0) return { text: "Out of stock", tone: "muted" as const };
  if (stock.lowStock) return { text: `Only ${stock.quantity} left`, tone: "warn" as const };
  return { text: "In stock", tone: "ok" as const };
}

export function ProductDetailCard({ part }: { part: ShoppingToolPart<"getProductDetails"> }) {
  const [selected, setSelected] = useState(0);

  if (part.state === "input-streaming" || part.state === "input-available") {
    return <ChatPending label="Looking up product details…" />;
  }
  if (part.state === "output-error") {
    return <ChatNotice tone="error">We couldn’t load that product right now. Please try again.</ChatNotice>;
  }
  if (part.state !== "output-available") return null;

  const product = part.output;
  if (!product.ok) return <ChatNotice tone="error">We couldn’t find that product in the store.</ChatNotice>;

  const stock = stockLabel(product.stock);
  const image = product.images[selected] ?? product.images[0];

  return (
    <article aria-label={product.name} className="w-full overflow-hidden rounded-lg border border-border bg-card">
      {image && (
        <div className="relative aspect-[4/3] bg-secondary">
          <Image src={image} alt={product.name} fill sizes="(min-width: 768px) 26rem, 90vw" className="object-cover" />
        </div>
      )}
      {product.images.length > 1 && (
        <div className="flex gap-2 px-3 pt-3" role="group" aria-label="Product images">
          {product.images.map((src, index) => (
            <button
              key={src}
              type="button"
              onClick={() => setSelected(index)}
              aria-label={`Show image ${index + 1} of ${product.images.length}`}
              aria-pressed={index === selected}
              className={cn(
                "relative size-12 overflow-hidden rounded-md border bg-secondary",
                index === selected ? "border-foreground" : "border-border",
              )}
            >
              <Image src={src} alt="" fill sizes="48px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
      <div className="space-y-3 p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold leading-tight">{product.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{product.price}</p>
          </div>
          <Badge
            variant={stock.tone === "ok" ? "secondary" : "outline"}
            className={cn("shrink-0", stock.tone === "warn" && "border-amber-500/40 text-amber-700 dark:text-amber-400")}
          >
            {stock.text}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">{product.description}</p>
        {product.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1" aria-label="Tags">
            {product.tags.slice(0, 6).map((tag) => (
              <li key={tag} className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                {tag}
              </li>
            ))}
          </ul>
        )}
        <Link
          href={`/products/${product.id}`}
          className="inline-flex text-sm font-medium text-foreground underline-offset-4 hover:underline"
        >
          View product page
        </Link>
      </div>
    </article>
  );
}
