import { tool } from "ai";
import { z } from "zod";
import { getCategories, getProductById, getProductStock, getProducts } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { runApiTool } from "./run-tool";

const PAGE_SIZE = 12;

const searchProductsInput = z.object({
  query: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe("Free-text search terms, e.g. 'hoodie' or 'water bottle'. Omit to browse."),
  category: z
    .string()
    .regex(/^[a-z0-9-]{1,50}$/)
    .optional()
    .describe("Category slug from getAllCategories. Only set it when the shopper wants one category."),
  page: z
    .number()
    .int()
    .min(1)
    .max(20)
    .optional()
    .describe("Results page, starting at 1. Use it when the shopper asks to see more."),
});

async function searchProductsStep({ query, category, page = 1 }: z.infer<typeof searchProductsInput>) {
  "use step";
  return runApiTool(async () => {
    const products = await getProducts({
      search: query || undefined,
      category,
      page,
      limit: PAGE_SIZE,
    });
    return {
      ok: true as const,
      query: query || null,
      category: category ?? null,
      page,
      hasMore: products.length === PAGE_SIZE,
      products: products.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        category: p.category,
        image: p.images[0] ?? null,
        price: formatPrice(p.price, p.currency),
        summary: p.description.slice(0, 160),
      })),
    };
  });
}

export const searchProducts = tool({
  description:
    "Search or browse the store catalog. Call it with no arguments to browse everything, with a query to search, or with a category slug to narrow. Returns a page of product summaries with formatted prices.",
  inputSchema: searchProductsInput,
  execute: searchProductsStep,
});

async function getAllCategoriesStep() {
  "use step";
  return runApiTool(async () => {
    const categories = await getCategories();
    return {
      ok: true as const,
      categories: categories.map((c) => ({
        slug: c.slug,
        name: c.name,
        productCount: c.productCount,
      })),
    };
  });
}

export const getAllCategories = tool({
  description:
    "List the store's current product categories with product counts. Use it before filtering by category, and when the shopper asks what the store sells.",
  inputSchema: z.object({}),
  execute: getAllCategoriesStep,
});

const productDetailsInput = z.object({
  productId: z
    .string()
    .trim()
    .regex(/^[a-z0-9_-]{1,100}$/i)
    .describe("The product id or slug from searchProducts."),
});

async function getProductDetailsStep({ productId }: z.infer<typeof productDetailsInput>) {
  "use step";
  return runApiTool(async () => {
    const [product, stock] = await Promise.all([
      getProductById(productId),
      getProductStock(productId),
    ]);
    return {
      ok: true as const,
      id: product.id,
      slug: product.slug,
      name: product.name,
      description: product.description,
      category: product.category,
      price: formatPrice(product.price, product.currency),
      images: product.images.slice(0, 4),
      tags: product.tags,
      featured: product.featured,
      stock: {
        inStock: stock.inStock,
        lowStock: stock.lowStock,
        quantity: stock.stock,
      },
    };
  });
}

export const getProductDetails = tool({
  description:
    "Get everything about one product: full description, price, images, tags and live stock. Use it whenever the shopper asks about a specific item.",
  inputSchema: productDetailsInput,
  execute: getProductDetailsStep,
});
