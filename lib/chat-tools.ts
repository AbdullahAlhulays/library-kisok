import "server-only";
import { catalogCounts, catalogGenres, findBooks, getBook, type CatalogCounts, type CatalogSearch } from "./books";
import type { ChatTool, ToolCall } from "./deepseek";
import type { Book } from "./types";

export const chatTools: ChatTool[] = [
  {
    type: "function", function: {
      name: "get_catalog_counts",
      description: "Get exact whole-library title and physical-copy totals, status counts, and a paginated list of counts for each title. Use for how many books/titles/copies the library has; never count search results. held_copies excludes sold copies; total_copies includes sold records. Totals cover the entire catalog regardless of pagination. Use next_offset for more titles and reply with book_ids=[] for statistics alone.",
      parameters: {
        type: "object", additionalProperties: false, properties: {
          offset: { type: "integer", minimum: 0, maximum: 2147483597 },
          limit: { type: "integer", minimum: 1, maximum: 50 },
        }
      },
    }
  },
  {
    type: "function", function: {
      name: "reply",
      description: "Finish the turn with a natural answer and book_ids to display as cards. For catalog facts call a catalog tool in this turn FIRST; IDs must come from its results. Show only books matching the visitor's constraints, in result order. Use an empty book_ids list for no matches, ambiguous/out-of-range references, or conversation needing no records. Greetings, thanks, preferences, usage help, private/unsupported requests, unrelated questions and safety support can finish here without a lookup.",
      parameters: {
        type: "object", additionalProperties: false, required: ["answer", "book_ids"],
        properties: { answer: { type: "string", minLength: 1, maxLength: 12000 },
          book_ids: { type: "array", maxItems: 100, items: { type: "integer", minimum: 1, maximum: 2147483647 } } }
      },
    }
  },
  {
    type: "function", function: {
      name: "search_books",
      description: "Search or recommend real catalog books. Combine filters with AND. Use short catalog keywords, not a whole question. Omit query when browsing or filtering by author/genre. For recommendations use available_only=true, limit=5 by default or the visitor's requested number (up to 100 per page). For more recommendations reuse the previous filters and advance offset by the previous limit to avoid repeating books. Start offset=0 for a new search or changed preferences. Genre is exact; use list_available_genres for spelling. Returns ordered books with metadata, availability and locations; keep this order in your answer.",
      parameters: {
        type: "object", additionalProperties: false, properties: {
          query: { type: "string", maxLength: 200, description: "Title, ISBN, or short topic keywords; try a shorter related keyword if no results." },
          title: { type: "string", maxLength: 200 }, author: { type: "string", maxLength: 200 },
          genre: { type: "string", maxLength: 200 }, publisher: { type: "string", maxLength: 200 },
          exclude_genre: { type: "string", maxLength: 200 }, available_only: { type: "boolean" },
          is_borrowable: { type: "boolean" }, is_sellable: { type: "boolean" },
          max_price: { type: "number", minimum: 0, maximum: 99999999.99, description: "Maximum book price in SAR." },
          page_count: { type: "integer", minimum: 1, maximum: 2147483647 },
          limit: { type: "integer", minimum: 1, maximum: 100 },
          offset: { type: "integer", minimum: 0, maximum: 2147483597 },
        }
      },
    }
  },
  {
    type: "function", function: {
      name: "get_book_details",
      description: "Retrieve a book by its catalog ID: author, publisher, genre, description, current physical-copy availability, next_return_date (an aggregate estimate only), and shelf rows/columns. Also selects it for follow-ups without changing the ordered search results. Search first if its ID is unknown; use session result order for ordinal references.",
      parameters: {
        type: "object", additionalProperties: false, required: ["book_id"],
        properties: { book_id: { type: "integer", minimum: 1, maximum: 2147483647 } }
      },
    }
  },
  {
    type: "function", function: {
      name: "list_available_genres", description: "List only genres represented in the PostgreSQL catalog.",
      parameters: { type: "object", additionalProperties: false, properties: {} },
    }
  },
  {
    type: "function", function: {
      name: "end_conversation", description: "Clear all conversation context when the visitor says they are finished or says goodbye. Do not end for a simple thank-you.",
      parameters: { type: "object", additionalProperties: false, properties: {} },
    }
  },
];

export type ValidatedTool =
  | { name: "reply"; args: { answer: string; book_ids: number[] }; }
  | { name: "search_books"; args: CatalogSearch; }
  | { name: "get_catalog_counts"; args: { offset?: number; limit?: number }; }
  | { name: "get_book_details"; args: { book_id: number; }; }
  | { name: "list_available_genres" | "end_conversation"; args: Record<string, never>; };

export function validateTool(call: ToolCall): ValidatedTool {
  const name = call.function.name;
  if (!chatTools.some(tool => tool.function.name === name)) throw new Error("Unknown tool. Use only the provided tools.");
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

// Explicit projection prevents future DB columns reaching the model.
export function modelBook(book: Book) {
  return {
    id: book.id, title: book.title, isbn: book.isbn,
    authors: book.authors.slice(0, 20), publisher: book.publisher, genre: book.genre,
    description: book.description?.slice(0, 1000) ?? null,
    publication_year: book.publication_year, page_count: book.page_count,
    available_count: book.available_count, next_return_date: book.next_return_date,
    total_copies: book.copies.length,
    held_copies: book.copies.filter(copy => copy.status !== "sold").length,
    borrowed_copies: book.copies.filter(copy => copy.status === "borrowed").length,
    reserved_copies: book.copies.filter(copy => copy.status === "reserved").length,
    unavailable_copies: book.copies.filter(copy => copy.status === "unavailable").length,
    sold_copies: book.copies.filter(copy => copy.status === "sold").length,
    price: book.price, currency: "SAR", is_borrowable: book.is_borrowable, is_sellable: book.is_sellable,
    copies: book.copies.slice(0, 30).map(({ copy_code, status, row_number, column_number }) => ({ copy_code, status, row_number, column_number }))
  };
}
