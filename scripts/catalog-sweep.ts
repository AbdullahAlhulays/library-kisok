// Offline regression check. Read base records independently of the assistant's public views.
import { loadEnvConfig } from "@next/env";
import { database } from "../lib/db";
import { answerQuestion } from "../lib/chat";
import { emptyContext } from "../lib/conversation";

loadEnvConfig(process.cwd());
delete process.env.DeepSeek_API;

async function sweep() {
  const db = database("librarian");
  const books = await db.query(`
    SELECT b.id, b.title, b.price, b.is_sellable,
           count(*) FILTER (WHERE c.status='available')::int AS available
    FROM books b LEFT JOIN book_copies c ON c.book_id=b.id
    GROUP BY b.id ORDER BY b.id`);
  const products = await db.query("SELECT id, name, stock, price, location FROM products ORDER BY id");
  if (!books.rowCount || !products.rowCount) throw Error("Run against a populated demonstration database");
  let passed = 0;
  let total = 0;
  function check(ok: boolean, label: string) {
    total++;
    if (ok) passed++;
    else console.error("FAIL", label);
  }

  for (const b of books.rows) {
    const first = await answerQuestion(emptyContext(), `Who wrote the book “${b.title}”?`);
    const next = await answerQuestion(first.context, "كم سعره؟");
    const authors = await db.query(
      `SELECT a.first_name || ' ' || a.last_name AS name
      FROM authors a JOIN book_authors ba ON ba.author_id=a.id WHERE ba.book_id=$1`,
      [b.id],
    );
    check(
      first.books[0]?.id === b.id &&
        authors.rows.every((a) => first.answer.includes(a.name)) &&
        first.answer.includes(b.available + " available"),
      "book " + b.id,
    );
    check(
      next.books[0]?.id === b.id &&
        next.answer.includes(b.is_sellable ? b.price + " SAR" : "غير معروض للبيع") &&
        next.answer.includes(b.available + " متاح"),
      "book follow-up " + b.id,
    );
  }

  for (const p of products.rows) {
    const first = await answerQuestion(emptyContext(), `وين ألاقي ${p.name}؟`);
    const next = await answerQuestion(first.context, "Is it in stock and how much does it cost?");
    check(
      first.products?.[0]?.id === p.id &&
        first.answer.includes(p.location) &&
        /[\u0600-\u06ff]/.test(first.answer),
      "product " + p.id,
    );
    check(
      next.products?.[0]?.id === p.id &&
        next.answer.includes(p.price + " SAR") &&
        next.answer.includes(p.stock ? p.stock + " in stock" : "Out of stock"),
      "product follow-up " + p.id,
    );
  }
  console.log({ passed, total, books: books.rowCount, products: products.rowCount });
  if (passed !== total) process.exitCode = 1;
}
sweep().finally(() => Promise.all([database("librarian").end(), database("public").end()]));
