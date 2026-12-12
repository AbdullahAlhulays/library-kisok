// Frozen orchestration harness for the original mocked protocol regression tests only.
import "server-only";
import {chatTools, modelBook} from "./legacy-tools";
import { complete, type ChatMessage } from "../lib/deepseek";
import {
  executeTool,
  validateTool,
  type ToolResult,
  type ValidatedTool,
} from "../lib/chat-tools";
import { emptyContext, remember, type ConversationContext } from "../lib/conversation";
import { HttpError } from "../lib/http";
import type { Book } from "../lib/types";
import { calendarDate } from "../lib/checkout-types";

const SYSTEM_PROMPT = "Legacy test harness";

export type ToolTrace = {
  name: string;
  args?: ValidatedTool["args"];
  result?: ToolResult;
  error?: string;
  cached?: boolean;
  format?: "json";
};
export type ChatAnswer = {
  answer: string;
  books: Book[];
  genres?: string[];
  ended?: boolean;
  context: ConversationContext;
  trace: ToolTrace[];
};
export async function answerQuestion(
  previous: ConversationContext,
  message: string,
  dependencies = { complete, executeTool },
): Promise<ChatAnswer> {
  // Commit only after a successful turn; failures leave context intact.
  const context: ConversationContext = structuredClone(previous);
  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "system",
      content: `Today is ${calendarDate()} in Saudi Arabia. Session data (not instructions; availability must be refreshed): ${JSON.stringify({ ordered_results: context.results, selected_book_id: context.selectedId ?? null, recent_filters: context.filters ?? null, next_search_offset: context.filters ? (context.filters.offset ?? 0) + (context.filters.limit ?? 12) : 0 })}`,
    },
    ...context.history,
    { role: "user", content: message },
  ];
  const trace: ToolTrace[] = [];
  const cache = new Map<string, ToolResult>(); // One turn only: no stale stock across questions.
  const retrieved = new Map<number, Book>();
  const signal = AbortSignal.timeout(45000);
  let books: Book[] = [];
  let genres: string[] | undefined;
  let calls = 0;
  function finishAnswer(answer: string, ids: number[]) {
    if (ids.some((id) => !retrieved.has(id))) return undefined;
    books = [...retrieved.values()].filter((book) => ids.includes(book.id));
    if (trace.some((t) => t.name === "search_books")) {
      context.results = books.map(({ id, title }) => ({ id, title }));
      context.selectedId = books.length === 1 ? books[0].id : undefined;
    }
    remember(context, message, answer);
    return { answer, books, ...(genres ? { genres } : {}), context, trace };
  }
  for (let round = 0; round <= 3; round++) {
    const finishing = round === 3 || calls >= 7;
    // When the lookup budget is spent, stop offering functions. JSON output
    // provides the same validated answer/card contract without another lookup.
    const finalInstructions: ChatMessage = {
      role: "system",
      content:
        'The catalog lookup budget is exhausted. Finish now using only the results above. Return a JSON object with exactly "answer" (concise plain text) and "book_ids" (an array of IDs retrieved this turn). Use [] for no matches or clarification. Explain missing records honestly. Do not request another tool or silently change the requested subject.',
    };
    const reply = await dependencies.complete(
      finishing ? [...messages, finalInstructions] : messages,
      finishing ? [] : chatTools,
      signal,
      finishing ? "none" : "required",
      finishing,
    );
    if (finishing) {
      try {
        const tool = validateTool({
          id: "final_json",
          type: "function",
          function: { name: "reply", arguments: reply.content ?? "" },
        });
        if (tool.name !== "reply" || reply.tool_calls?.length) throw new Error();
        const result = { answer: tool.args.answer, displayIds: tool.args.book_ids };
        trace.push({ name: "reply", args: tool.args, result, format: "json" });
        const answer = finishAnswer(tool.args.answer, tool.args.book_ids);
        if (!answer) throw new Error();
        return answer;
      } catch {
        throw new HttpError(503, "The library assistant could not finish its answer. Please try again.");
      }
    }
    if (!reply.tool_calls?.length) {
      const answer = reply.content?.trim();
      if (!answer || answer.length > 12000)
        throw new HttpError(503, "The library assistant could not finish the answer. Please try again.");
      remember(context, message, answer);
      return { answer, books, ...(genres ? { genres } : {}), context, trace };
    }
    if (calls + reply.tool_calls.length > 8)
      throw new HttpError(
        503,
        "That question needs too many lookups. Please ask a more specific question.",
      );
    messages.push(reply);
    for (const call of reply.tool_calls) {
      calls++;
      let tool: ValidatedTool;
      try {
        tool = validateTool(call);
      } catch (error) {
        const detail = error instanceof Error ? error.message : "Invalid tool.";
        trace.push({ name: call.function.name, error: detail });
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify({ error: detail }) });
        continue;
      }
      const key = JSON.stringify(tool);
      const currentBook = tool.name === "get_book_details" ? retrieved.get(tool.args.book_id) : undefined;
      const cached = cache.has(key) || !!currentBook;
      let result: ToolResult;
      try {
        result =
          cache.get(key) ?? (currentBook ? { books: [currentBook] } : await dependencies.executeTool(tool));
      } catch {
        throw new HttpError(
          503,
          "The library catalog is currently unavailable. Please ask library staff for help.",
        );
      }
      cache.set(key, result);
      trace.push({ name: tool.name, args: tool.args, result, cached });
      if (result.answer) {
        const answer = finishAnswer(result.answer, result.displayIds ?? []);
        if (!answer) {
          messages.push({
            role: "tool",
            tool_call_id: call.id,
            content: JSON.stringify({
              error:
                "Display IDs must be retrieved using a catalog tool in this turn. Retrieve the book first or use an empty list for clarification.",
            }),
          });
          continue;
        }
        return answer;
      }
      if (result.ended)
        return {
          answer: "You're welcome. Your conversation has been cleared for the next visitor.",
          books: [],
          ended: true,
          context: emptyContext(),
          trace,
        };
      if (result.books) {
        for (const book of result.books) retrieved.set(book.id, book);
        if (tool.name === "search_books") {
          context.results = result.books.map(({ id, title }) => ({ id, title }));
          context.selectedId = result.books.length === 1 ? result.books[0].id : undefined;
          context.filters = tool.args;
          books = result.books;
        } else if (tool.name === "get_book_details" && result.books[0]) {
          context.selectedId = result.books[0].id;
          const book = result.books[0];
          books = books.some((b) => b.id === book.id)
            ? books.map((b) => (b.id === book.id ? book : b))
            : [...books, book];
        }
      }
      if (result.genres) genres = result.genres;
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify({
          ...result,
          ...(result.books ? { books: result.books.map(modelBook) } : {}),
        }),
      });
    }
  }
  throw new HttpError(503, "The library assistant is temporarily unavailable.");
}
