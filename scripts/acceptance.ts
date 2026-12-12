// New holdout prompts. Expected values come from separate SQL reads, never the assistant trace.
import { loadEnvConfig } from "@next/env";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { database } from "../lib/db";
import { answerQuestion, type ChatAnswer } from "../lib/chat";
import { emptyContext } from "../lib/conversation";
import type { Book, Product } from "../lib/types";
loadEnvConfig(process.cwd());
const offline = process.argv.includes("--offline");
if (offline) delete process.env.DeepSeek_API;

async function main() {
  const reader = database("public");
  const products = (await reader.query<Product>("SELECT * FROM public_products")).rows;
  const books = (await reader.query<Book>("SELECT * FROM public_catalog")).rows;
  const cases: [string, (result: ChatAnswer) => void, string?][] = [];
  function product(question: string, name: string, session?: string) {
    cases.push([
      question,
      (r) => {
        const expected = products.find((p) => p.name === name)!;
        assert.ok(expected);
        assert.ok(r.products?.some((p) => p.id === expected.id));
        assert.ok(r.answer.includes(expected.location) && r.answer.includes(expected.price));
        assert.ok(
          expected.stock ? r.answer.includes(String(expected.stock)) : /out of stock|نفد/i.test(r.answer),
        );
      },
      session,
    ]);
  }
  product("Any gel pens here?", "Tide Blue Gel Pen");
  product("Where do you keep erasers?", "Cloud White Eraser");
  product("Can I get an A5 notebook?", "Palm A5 Notebook", "paper");
  product("What does it cost?", "Palm A5 Notebook", "paper");
  product("كم سعر ورق الطباعة؟", "Bright A4 Printer Paper");
  product("I need something for sharpening a pencil", "Brass Pencil Sharpener");
  product("Do you sell sticky notes?", "Apricot Sticky Notes");
  product("هل عندكم مسطرة؟", "Clear Metric Ruler");
  product("Charcoal drawing kit availability please", "Charcoal Drawing Kit");
  product("How much is the brass bookmark?", "Crescent Brass Bookmark");
  product("I want a ring binder", "Indigo Ring Binder");
  product("got any highlighters?", "Citrus Highlighters");
  product("Looking for a sketchbook", "Coast Sketchbook");
  product("Where are the A4 folders?", "Sand A4 Folder");
  product("Do you carry black pens?", "Midnight Black Pen");
  product("Any watercolours in stock?", "Oasis Watercolour Set");
  product("وين ألاقي دفتر؟", "Palm A5 Notebook");
  product("Any noteboks for sale?", "Palm A5 Notebook");
  for (const [q, title] of [
    ["Who published Readable JavaScript?", "Readable JavaScript"],
    ["Where is the book called The Nature of Light?", "The Nature of Light"],
    ["كم سعر كتاب بايثون؟", "Python Programming"],
    ["Any copies of The Urban Garden left?", "The Urban Garden"],
    ["I'd like to buy Practical TypeScript", "Practical TypeScript"],
    ["Tell me about the book Patterns and Proofs", "Patterns and Proofs"],
    ["Look up The Last Olive Tree", "The Last Olive Tree"],
    ["Where can I get a copy of Pratical Statistics?", "Practical Statistics"],
    ["Can you show me ISBN 9781000000006?", "Modern Arabic Literature"],
    ["I want something about astronomy", "A Brief History of Astronomy"],
  ])
    cases.push([
      q,
      (r) => {
        const book = books.find((b) => b.title === title)!;
        assert.ok(book && r.books.some((b) => b.id === book.id));
        assert.ok(r.answer.includes(book.title) && r.answer.includes(book.price));
        if (q.includes("published")) assert.ok(r.answer.includes(book.publisher!));
        if (q.startsWith("Where"))
          for (const copy of book.copies.filter((c) => c.status === "available"))
            assert.ok(r.answer.includes("Row " + copy.row_number + ", column " + copy.column_number));
      },
    ]);
  cases.push(
    [
      "What can I buy in stationery with 6 SAR or less?",
      (r) => assert.ok(r.products?.length && r.products.every((p) => Number(p.price) <= 6)),
    ],
    [
      "Only in-stock supplies for up to 15 SAR",
      (r) => assert.ok(r.products?.length && r.products.every((p) => p.stock > 0 && Number(p.price) <= 15)),
    ],
    [
      "Please find Zorlimax moon chalk",
      (r) => assert.ok(!r.products?.length && !r.books.length && /no match/i.test(r.answer)),
    ],
    [
      "Have you got the book Lanterns of Vexlor?",
      (r) => assert.ok(!r.books.length && /no match/i.test(r.answer)),
    ],
    ["How many days may I keep my loan?", (r) => assert.match(r.answer, /1–3/)],
    ["كيف أحجز كتاباً؟", (r) => assert.match(r.answer, /الحجز|للحجز/)],
    ["How do I use this touch screen?", (r) => assert.match(r.answer, /Browse titles/)],
    ["What different genres are on your shelves?", (r) => assert.ok(r.genres?.includes("Science"))],
    [
      "How many titles are in this library altogether?",
      (r) => assert.ok(r.answer.includes(String(books.length) + " titles")),
    ],
    [
      "Recommend three available books for me",
      (r) => assert.ok(r.books.length === 3 && r.books.every((b) => b.available_count)),
      "picks",
    ],
    [
      "Where is number two?",
      (r) =>
        assert.deepEqual(
          r.books.map((b) => b.id),
          [books.filter((b) => b.available_count).sort((a, b) => a.id - b.id)[1].id],
        ),
      "picks",
    ],
    [
      "What else is similar to Clean Code?",
      (r) =>
        assert.ok(
          r.books.length && r.books.every((b) => b.genre === "Programming" && b.title !== "Clean Code"),
        ),
    ],
    [
      "Show available science books that cost at most 80 SAR",
      (r) =>
        assert.ok(
          r.books.length &&
            r.books.every((b) => b.genre === "Science" && b.available_count && Number(b.price) <= 80),
        ),
    ],
    [
      "Do you have any books by Adam Chen about statistics?",
      (r) =>
        assert.ok(
          r.books.length &&
            r.books.every((b) => b.authors.includes("Adam Chen") && b.title.includes("Statistics")),
        ),
    ],
  );
  const results: { q: string; source: string; pass: boolean; issue?: string }[] = [];
  const groups = new Map<string, typeof cases>();
  for (const item of cases)
    groups.set(item[2] ?? item[0], [...(groups.get(item[2] ?? item[0]) ?? []), item]);
  const queue = [...groups.values()];
  await Promise.all(
    Array.from({ length: 2 }, async () => {
      while (queue.length) {
        let context = emptyContext();
        for (const [q, verify] of queue.shift()!) {
          const result = await answerQuestion(context, q);
          context = result.context;
          try {
            for (const p of result.products ?? [])
              assert.deepEqual(
                p,
                products.find((x) => x.id === p.id),
              );
            for (const b of result.books)
              assert.deepEqual(
                b,
                books.find((x) => x.id === b.id),
              );
            if (/[\u0600-\u06ff]/.test(q)) assert.match(result.answer, /[\u0600-\u06ff]/);
            verify(result);
            results.push({ q, source: result.source, pass: true });
          } catch {
            console.log("FAIL", q, result.source, result.answer.slice(0, 145));
            results.push({ q, source: result.source, pass: false, issue: result.answer });
          }
        }
      }
    }),
  );
  await mkdir("reports", { recursive: true });
  await writeFile(
    offline ? "reports/offline-functional.json" : "reports/functional.json",
    JSON.stringify(results, null, 2),
  );
  for (const source of ["all", "deepseek", "local", "guard"]) {
    const group = results.filter((r) => source === "all" || r.source === source);
    console.log(source, group.filter((r) => r.pass).length, "/", group.length);
  }
  if (results.some((r) => !r.pass)) process.exitCode = 1;
}
main().finally(() => database("public").end());
