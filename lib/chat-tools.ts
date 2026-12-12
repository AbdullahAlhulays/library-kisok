import "server-only";
import { catalogCounts, catalogGenres, findBooks, getBook, type CatalogCounts, type CatalogSearch } from "./books";
import type { ToolCall } from "./deepseek";
import type { Book } from "./types";

export type ValidatedTool =
  | { name: "reply"; args: { answer: string; book_ids: number[] }; }
  | { name: "search_books"; args: CatalogSearch; }
  | { name: "get_catalog_counts"; args: { offset?: number; limit?: number }; }
  | { name: "get_book_details"; args: { book_id: number; }; }
  | { name: "list_available_genres" | "end_conversation"; args: Record<string, never>; };

export function validateTool(call: ToolCall): ValidatedTool {
  const name = call.function.name;
  if (!["search_books","get_book_details","get_catalog_counts","list_available_genres","reply","end_conversation"].includes(name)) throw new Error("Unknown tool. Use only the provided tools.");
  let args: Record<string, unknown>;
  try {
    if (call.function.arguments.length > 16000) throw new Error();
    args = JSON.parse(call.function.arguments);
    if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error();
  } catch { throw new Error("Tool arguments must be a JSON object."); }
  const allowed = name === "search_books"
    ? ["query", "title", "author", "genre", "publisher", "exclude_genre", "available_only", "is_borrowable", "is_sellable", "max_price", "page_count", "limit", "offset"]
    : name === "get_catalog_counts" ? ["offset", "limit"]
    : name === "get_book_details" ? ["book_id"] : name === "reply" ? ["answer", "book_ids"] : [];
  if (Object.keys(args).some(key => !allowed.includes(key))) throw new Error("Unexpected tool argument.");
  for (const [key, value] of Object.entries(args)) {
    if (key === "book_ids") {
      if (!Array.isArray(value) || value.length > 100 || new Set(value).size !== value.length ||
          value.some(id => typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || id > 2147483647)) throw new Error("book_ids must be up to 100 distinct catalog IDs.");
    } else if (["book_id", "limit", "page_count", "offset"].includes(key)) {
      const minimum = key === "offset" ? 0 : 1;
      const maximum = key === "offset" ? 2147483597 : key === "limit" ? (name === "get_catalog_counts" ? 50 : 100) : 2147483647;
      if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum || value > maximum) throw new Error("Invalid numeric tool argument.");
    } else if (["available_only", "is_borrowable", "is_sellable"].includes(key)) {
      if (typeof value !== "boolean") throw new Error("Catalog flags must be boolean.");
    } else if (key === "max_price") {
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 99999999.99) throw new Error("Invalid price.");
    } else if (key === "answer") {
      if (typeof value !== "string" || !value.trim() || value.length > 12000) throw new Error("Reply must be text of 1–12000 characters.");
      args[key] = value.trim();
    } else {
      if (typeof value !== "string" || !value.trim() || value.length > 200) throw new Error("Catalog filters must be strings of 1–200 characters.");
      args[key] = value.trim();
    }
  }
  if (name === "get_book_details" && args.book_id === undefined) throw new Error("book_id is required.");
  if (name === "reply" && (args.answer === undefined || args.book_ids === undefined)) throw new Error("answer and book_ids are required.");
  return { name, args } as ValidatedTool;
}

export type ToolResult = { answer?: string; displayIds?: number[]; books?: Book[]; counts?: CatalogCounts; genres?: string[]; ended?: boolean; error?: string; };
export async function executeTool(tool: ValidatedTool): Promise<ToolResult> {
  switch (tool.name) {
    case "get_catalog_counts": return { counts: await catalogCounts(tool.args.offset, tool.args.limit) };
    case "reply": return { answer: tool.args.answer, displayIds: tool.args.book_ids };
    case "search_books": return { books: await findBooks(tool.args) };
    case "get_book_details": {
      const book = await getBook(tool.args.book_id);
      return book ? { books: [book] } : { books: [], error: "Book not found in the catalog. Search again or ask the visitor." };
    }
    case "list_available_genres": return { genres: await catalogGenres() };
    case "end_conversation": return { ended: true };
  }
}
