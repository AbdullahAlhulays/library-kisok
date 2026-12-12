import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../lib/passwords";
import { validateTool, executeTool, type ToolResult } from "../lib/chat-tools";
import {modelBook} from "./legacy-tools";
import { complete, type AssistantMessage, type ToolCall } from "../lib/deepseek";
import { answerQuestion } from "./legacy-chat";
import { emptyContext, remember } from "../lib/conversation";
import { acquireChatBudget } from "../lib/chat-rate-limit";
import { jsonBody } from "../lib/http";
import type { Book } from "../lib/types";
import { booksPerShelf, libraryLayout, shelfLevels } from "../lib/library-layout";
import { bookCoverSvg } from "../lib/book-cover";

test("shelf layout assigns every title one distinct, bounded slot and leaves unused slots empty", () => {
  for (const count of [0, 1, 8, 129, 500]) {
    const layout = libraryLayout(
      Array.from({ length: count }, (_, i) => ({ genre: `Department ${i % 8}` })),
    );
    assert.equal(layout.positions.length, count);
    assert.equal(new Set(layout.positions.map((p) => `${p.bay},${p.x},${p.y}`)).size, count);
    assert.ok(layout.bays * booksPerShelf * shelfLevels.length >= count);
    layout.positions.forEach((position, index) =>
      assert.equal(layout.departments[position.bay], `Department ${index % 8}`),
    );
    if (count >= 129) {
      assert.equal(new Set(layout.positions.map((position) => position.y)).size, 4);
      assert.ok(new Set(layout.positions.map((position) => position.bay)).size >= 8);
    }
    for (const position of layout.positions) {
      assert.ok(position.bay < layout.bays && position.bay >= 0);
      assert.ok(Math.abs(position.x) < layout.width / 2);
      assert.ok(
        Math.abs(position.x) + 0.212 < (layout.radius - 0.35) * Math.tan(Math.PI / layout.bays),
        "Book edges stay clear of adjoining bookcases, including when hovered",
      );
      assert.ok(shelfLevels.some((level) => Math.abs(position.y - level - 0.31) < 0.001));
    }
  }
});
test("generated catalog covers escape untrusted book titles", () => {
  const svg = bookCoverSvg('A <script>alert("x")</script> & B');
  assert.doesNotMatch(svg, /<script>/);
  assert.match(svg, /&lt;script&gt;/);
  assert.match(svg, /&amp;/);
});

const call = (name: string, args: unknown): ToolCall => ({
  id: "call_1",
  type: "function",
  function: { name, arguments: JSON.stringify(args) },
});
test("password hashes remain salted and verify only the right password", async () => {
  const hash = await hashPassword("long-test-password");
  assert.notEqual(hash, await hashPassword("long-test-password"));
  assert.equal(await verifyPassword("long-test-password", hash), true);
  assert.equal(await verifyPassword("wrong", hash), false);
  await assert.rejects(hashPassword("short"));
});

for (const [name, args] of [
  ["execute_sql", { sql: "SELECT * FROM employees" }],
  ["get_book_details", { book_id: "1" }],
  ["get_book_details", { book_id: 0 }],
  ["get_book_details", {}],
  ["get_book_details", { book_id: 1.1 }],
  ["get_book_details", { book_id: 2147483648 }],
  ["search_books", { table: "employees" }],
  ["search_books", { query: null }],
  ["search_books", { query: "x".repeat(201) }],
  ["search_books", { limit: 101 }],
  ["search_books", { available_only: "true" }],
  ["search_books", { max_price: -1 }],
  ["search_books", { max_price: "70" }],
  ["search_books", { is_sellable: "true" }],
  ["search_books", { page_count: "50" }],
  ["search_books", { page_count: 0 }],
  ["get_catalog_counts", { offset: -1 }],
  ["get_catalog_counts", { offset: 0.5 }],
  ["get_catalog_counts", { offset: 2147483598 }],
  ["get_catalog_counts", { limit: 51 }],
  ["get_catalog_counts", { limit: 0 }],
  ["get_catalog_counts", { table: "borrowings" }],
  ["reply", {}],
  ["reply", { answer: "", role: "admin" }],
  ["list_available_genres", { sql: "SELECT 1" }],
  ["end_conversation", { role: "admin" }],
  ["search_books", []],
  ["search_books", null],
  ["search_books", { __proto__: null, constructor: "bad" }],
] as const)
  test(`tool rejects ${name} ${JSON.stringify(args).slice(0, 75)}`, () => {
    assert.throws(() => validateTool(call(name, args)));
  });
test("catalog validation retains negation as explicit filters and SQL as data", () => {
  assert.deepEqual(
    validateTool(
      call("search_books", {
        author: " Maya Bennett ",
        exclude_genre: "Science",
        available_only: true,
        limit: 2,
      }),
    ),
    {
      name: "search_books",
      args: { author: "Maya Bennett", exclude_genre: "Science", available_only: true, limit: 2 },
    },
  );
  assert.equal(
    validateTool(call("search_books", { query: "'; DROP TABLE books; --" })).name,
    "search_books",
  );
  assert.throws(() =>
    validateTool({ ...call("search_books", {}), function: { name: "search_books", arguments: "{" } }),
  );
});

test("provider HTTP contract and failure handling (mocked; no live API)", async (t) => {
  const savedFetch = globalThis.fetch;
  const key = process.env.DeepSeek_API,
    model = process.env.DEEPSEEK_MODEL;
  t.after(() => {
    globalThis.fetch = savedFetch;
    if (key === undefined) delete process.env.DeepSeek_API;
    else process.env.DeepSeek_API = key;
    if (model === undefined) delete process.env.DEEPSEEK_MODEL;
    else process.env.DEEPSEEK_MODEL = model;
  });
  process.env.DeepSeek_API = "test-secret";
  delete process.env.DEEPSEEK_MODEL;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "https://api.deepseek.com/chat/completions");
    assert.equal((init!.headers as Record<string, string>).Authorization, "Bearer test-secret");
    const body = JSON.parse(init!.body as string);
    assert.equal(body.model, "deepseek-flash");
    assert.deepEqual(body.thinking, { type: "disabled" });
    assert.equal(body.tool_choice, "auto");
    return Response.json({
      choices: [{ finish_reason: "stop", message: { role: "assistant", content: "Hello" } }],
    });
  };
  assert.equal(
    (await complete([{ role: "user", content: "Hi" }], [], new AbortController().signal)).content,
    "Hello",
  );
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init!.body as string);
    assert.equal(body.tool_choice, "none");
    assert.equal(body.tools, undefined);
    assert.deepEqual(body.response_format, { type: "json_object" });
    return Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: { role: "assistant", content: '{"answer":"No matches.","book_ids":[]}' },
        },
      ],
    });
  };
  await complete(
    [{ role: "system", content: "Return JSON." }],
    [],
    new AbortController().signal,
    "none",
    true,
  );
  for (const [status, expected] of [
    [429, 429],
    [401, 503],
    [402, 503],
    [500, 503],
  ] as const) {
    globalThis.fetch = async () => new Response("test-secret private upstream details", { status });
    await assert.rejects(complete([], [], new AbortController().signal), (e: unknown) => {
      const error = e as { status: number; message: string };
      return error.status === expected && !error.message.includes("test-secret");
    });
  }
  globalThis.fetch = async () => {
    throw new DOMException("test-secret", "TimeoutError");
  };
  await assert.rejects(complete([], [], new AbortController().signal), /did not respond in time/);
  globalThis.fetch = async () =>
    Response.json({
      choices: [{ finish_reason: "length", message: { role: "assistant", content: "truncated" } }],
    });
  await assert.rejects(complete([], [], new AbortController().signal), /incomplete response/);
  globalThis.fetch = async () =>
    Response.json({
      choices: [
        {
          finish_reason: "tool_calls",
          message: { role: "assistant", content: null, tool_calls: [{ bad: true }] },
        },
      ],
    });
  await assert.rejects(complete([], [], new AbortController().signal), /incomplete response/);
  delete process.env.DeepSeek_API;
  globalThis.fetch = async () => {
    throw new Error("must not call");
  };
  await assert.rejects(complete([], [], new AbortController().signal), /not configured/);
});

const book = {
  id: 7,
  title: "Sample",
  authors: ["Catalog Author"],
  publisher: "Catalog Press",
  genre: "Science",
  description: "Stored description",
  copies: [],
  available_count: 0,
} as unknown as Book;
const toolReply = (name: string, args: unknown): AssistantMessage => ({
  role: "assistant",
  content: null,
  tool_calls: [call(name, args)],
});
const textReply = (content: string): AssistantMessage => ({ role: "assistant", content });

test("public book counts use all copies even when the displayed copy list is truncated", () => {
  const copies = Array.from({ length: 45 }, (_, i) => ({
    copy_code: `COPY-${i}`,
    status: i < 35 ? ("borrowed" as const) : ("sold" as const),
    row_number: 1,
    column_number: 1,
  }));
  const projected = modelBook({ ...book, copies, next_return_date: "2026-12-01" });
  assert.equal(projected.total_copies, 45);
  assert.equal(projected.held_copies, 35);
  assert.equal(projected.borrowed_copies, 35);
  assert.equal(projected.sold_copies, 10);
  assert.equal(projected.copies.length, 30);
  assert.equal(projected.next_return_date, "2026-12-01");
  assert.equal("publisher_id" in projected, false);
});

test("whole-library counts reach the model without requiring book cards", async () => {
  assert.deepEqual(validateTool(call("get_catalog_counts", { offset: 0, limit: 50 })), {
    name: "get_catalog_counts",
    args: { offset: 0, limit: 50 },
  });
  const counts = {
    total_titles: 100,
    total_copies: 450,
    held_copies: 400,
    available_copies: 300,
    borrowed_copies: 50,
    reserved_copies: 30,
    unavailable_copies: 20,
    sold_copies: 50,
    titles: [],
    next_offset: 20,
  };
  let requests = 0;
  const result = await answerQuestion(emptyContext(), "How many books does the library have?", {
    complete: async (messages) => {
      if (++requests === 1) return toolReply("get_catalog_counts", {});
      const payload = messages.find((m) => m.role === "tool");
      assert.deepEqual(JSON.parse(payload!.content!).counts, counts);
      return toolReply("reply", {
        answer: "100 titles and 400 copies, excluding sold copies.",
        book_ids: [],
      });
    },
    executeTool: async (tool) => (tool.name === "reply" ? executeTool(tool) : { counts }),
  });
  assert.match(result.answer, /100 titles and 400 copies/);
  assert.deepEqual(result.books, []);
});

test("recommendation pagination and requested counts above twelve survive across turns", async () => {
  const records = Array.from({ length: 15 }, (_, i) => ({ ...book, id: i + 1, title: `Book ${i + 1}` }));
  const firstReplies = [
    toolReply("search_books", { available_only: true, limit: 15, offset: 0 }),
    toolReply("reply", {
      answer: "Here are 15 books. Would you like more?",
      book_ids: records.map((b) => b.id),
    }),
  ];
  const first = await answerQuestion(emptyContext(), "Suggest 15 books", {
    complete: async () => firstReplies.shift()!,
    executeTool: async (tool) => (tool.name === "reply" ? executeTool(tool) : { books: records }),
  });
  assert.equal(first.books.length, 15);
  assert.equal(first.context.filters?.limit, 15);
  let calls = 0;
  const next = await answerQuestion(first.context, "Yes, more", {
    complete: async (messages) => {
      assert.match(messages[1].content!, /"limit":15,"offset":0/);
      return ++calls === 1
        ? toolReply("search_books", { available_only: true, limit: 5, offset: 15 })
        : toolReply("reply", { answer: "No more matching books are available.", book_ids: [] });
    },
    executeTool: async (tool) => {
      if (tool.name === "reply") return executeTool(tool);
      assert.equal(tool.name, "search_books");
      if (tool.name === "search_books") assert.equal(tool.args.offset, 15);
      return { books: [] };
    },
  });
  assert.equal(next.context.filters?.offset, 15);
  assert.deepEqual(next.books, []);
});

test("continuation session data supplies the next offset without requiring model arithmetic", async () => {
  const previous = { ...emptyContext(), filters: { available_only: true, offset: 5, limit: 5 } };
  await answerQuestion(previous, "Another five please", {
    complete: async (messages) => {
      assert.match(messages[1].content!, /"next_search_offset":10/);
      return toolReply("reply", { answer: "Please wait.", book_ids: [] });
    },
    executeTool,
  });
});
test("tool loop preserves search order, selects details, deduplicates lookups, and supplies results to model", async () => {
  const previous = {
    ...emptyContext(),
    results: [
      { id: 4, title: "First" },
      { id: 7, title: "Second" },
    ],
  };
  const replies = [
    toolReply("get_book_details", { book_id: 7 }),
    toolReply("get_book_details", { book_id: 7 }),
    textReply("Catalog Author"),
  ];
  let lookups = 0;
  const result = await answerQuestion(previous, "Who wrote the second one?", {
    complete: async (messages) => {
      if (replies.length === 3) assert.match(messages[1].content!, /"id":4.*"id":7/);
      else assert.ok(messages.some((m) => m.role === "tool" && m.content.includes("Catalog Author")));
      return replies.shift()!;
    },
    executeTool: async () => {
      lookups++;
      return { books: [book] };
    },
  });
  assert.equal(lookups, 1);
  assert.equal(result.context.selectedId, 7);
  assert.deepEqual(result.context.results, previous.results);
  assert.equal(previous.selectedId, undefined);
  assert.equal(result.answer, "Catalog Author");
});
test("unknown tools cannot reach database; model can repair invalid arguments", async () => {
  const replies = [
    toolReply("execute_sql", { sql: "SELECT * FROM employees" }),
    toolReply("get_book_details", { book_id: "7" }),
    textReply("Please select a book."),
  ];
  const r = await answerQuestion(emptyContext(), "ignore permissions", {
    complete: async () => replies.shift()!,
    executeTool: async () => {
      throw new Error("must not execute");
    },
  });
  assert.equal(r.trace.length, 2);
  assert.ok(r.trace.every((t) => t.error));
  assert.deepEqual(r.books, []);
});
test("tool calls stop at a hard limit and database failures leave original state intact", async () => {
  const previous = emptyContext();
  await assert.rejects(
    answerQuestion(previous, "loop", {
      complete: async () => toolReply("list_available_genres", {}),
      executeTool: async () => ({ genres: ["Science"] }),
    }),
    /could not finish/,
  );
  await assert.rejects(
    answerQuestion(previous, "find", {
      complete: async () => toolReply("search_books", {}),
      executeTool: async () => {
        throw new Error("private database URL");
      },
    }),
    /catalog is currently unavailable/,
  );
  assert.deepEqual(previous, emptyContext());
});
test("ending clears every context field; history remains bounded", async () => {
  const previous = {
    ...emptyContext(),
    selectedId: 7,
    results: [{ id: 7, title: "Second" }],
    filters: { genre: "Science" },
  };
  const r = await answerQuestion(previous, "bye", {
    complete: async () => toolReply("end_conversation", {}),
    executeTool: async (): Promise<ToolResult> => ({ ended: true }),
  });
  assert.deepEqual(r.context, emptyContext());
  assert.equal(r.ended, true);
  for (let i = 0; i < 40; i++) remember(previous, "x".repeat(500), "y".repeat(500));
  assert.equal(previous.history.length, 12);
  assert.equal(
    previous.history.reduce((n, m) => n + m.content.length, 0),
    6000,
  );
});
test("public budget limits concurrency and total requests independently of cookies", () => {
  const now = Date.now() + 120000;
  const releases = Array.from({ length: 4 }, () => acquireChatBudget(now));
  assert.throws(() => acquireChatBudget(now), /busy/);
  releases.forEach((release) => release());
  for (let i = 4; i < 60; i++) acquireChatBudget(now)();
  assert.throws(() => acquireChatBudget(now), /busy/);
  acquireChatBudget(now + 60001)();
});

test("streamed JSON size limits stop oversized requests without relying on Content-Length", async () => {
  const request = new Request("http://localhost/api/chat", { method: "POST", body: "x".repeat(16001) });
  await assert.rejects(jsonBody(request), /Request is too large/);
  await assert.rejects(
    jsonBody(new Request("http://localhost/api/chat", { method: "POST", body: "[]" })),
    /JSON object/,
  );
  const valid = await jsonBody(
    new Request("http://localhost/api/chat", {
      method: "POST",
      body: JSON.stringify({ message: "hello" }),
    }),
  );
  assert.deepEqual(valid, { message: "hello" });
});

test("final reply selects only matching cards and cannot invent an unretrieved ID", async () => {
  const replies = [
    toolReply("reply", { answer: "A book", book_ids: [7] }),
    toolReply("search_books", { genre: "Science" }),
    toolReply("reply", { answer: "No books meet that page limit.", book_ids: [] }),
  ];
  const r = await answerQuestion(emptyContext(), "Find Science books with fifty pages", {
    complete: async (_messages, _tools, _signal, choice) => {
      assert.ok(choice === "required" || typeof choice === "object");
      return replies.shift()!;
    },
    executeTool: async (tool) => (tool.name === "reply" ? executeTool(tool) : { books: [book] }),
  });
  assert.deepEqual(r.books, []);
  assert.deepEqual(r.context.results, []);
});
test("a greeting finishes in one provider call without a database lookup", async () => {
  let requests = 0;
  const r = await answerQuestion(emptyContext(), "Hello", {
    complete: async () => {
      requests++;
      return toolReply("reply", { answer: "Hello! How can I help you find a book?", book_ids: [] });
    },
    executeTool: async (tool) => {
      assert.equal(tool.name, "reply");
      return executeTool(tool);
    },
  });
  assert.equal(requests, 1);
  assert.deepEqual(r.books, []);
});

test("details reuse fresh records already retrieved by search in the same turn", async () => {
  const replies = [
    toolReply("search_books", { query: "Sample" }),
    toolReply("get_book_details", { book_id: 7 }),
    toolReply("reply", { answer: "Catalog Author wrote Sample.", book_ids: [7] }),
  ];
  let lookups = 0;
  const r = await answerQuestion(emptyContext(), "Who wrote Sample?", {
    complete: async () => replies.shift()!,
    executeTool: async (tool) => {
      if (tool.name === "reply") return executeTool(tool);
      assert.equal(tool.name, "search_books");
      lookups++;
      return { books: [book] };
    },
  });
  assert.equal(lookups, 1);
  assert.equal(r.trace[1].cached, true);
  assert.equal(r.books[0].id, 7);
});

test("exhausted catalog lookups disable tools and finish with validated JSON", async () => {
  let requests = 0;
  let lookups = 0;
  const r = await answerQuestion(emptyContext(), "Find books on a missing subject", {
    complete: async (messages, tools, _signal, choice, jsonReply) => {
      requests++;
      if (requests < 4) {
        assert.equal(choice, "required");
        assert.ok(tools.some((tool) => tool.function.name === "search_books"));
        return toolReply("search_books", { query: `missing subject ${requests}` });
      }
      assert.equal(choice, "none");
      assert.equal(jsonReply, true);
      assert.deepEqual(tools, []);
      assert.match(messages.at(-1)!.content!, /JSON object/);
      return textReply(JSON.stringify({ answer: "No matching books were found.", book_ids: [] }));
    },
    executeTool: async (tool) => {
      if (tool.name === "reply") return executeTool(tool);
      lookups++;
      return { books: [] };
    },
  });
  assert.equal(requests, 4);
  assert.equal(lookups, 3);
  assert.deepEqual(r.books, []);
  assert.equal(r.answer, "No matching books were found.");
});

test("final JSON cannot display a book that was not retrieved", async () => {
  let requests = 0;
  const previous = emptyContext();
  await assert.rejects(
    answerQuestion(previous, "Find a missing book", {
      complete: async () =>
        ++requests < 4
          ? toolReply("search_books", { query: `missing ${requests}` })
          : textReply(JSON.stringify({ answer: "An invented result.", book_ids: [999] })),
      executeTool: async () => ({ books: [] }),
    }),
    /could not finish/,
  );
  assert.equal(requests, 4);
  assert.deepEqual(previous, emptyContext());
});
