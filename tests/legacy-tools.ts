// Tool declarations used only by the historical mocked conversation tests.
import type {ChatTool} from "../lib/deepseek";
import type {Book} from "../lib/types";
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
