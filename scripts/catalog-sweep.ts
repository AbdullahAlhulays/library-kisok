// Offline regression check. Read base records independently of the assistant's public views.
import { loadEnvConfig } from "@next/env";
import { searchBooks } from "../lib/books";
import { translatedTitle, arabic } from "../lib/arabic";
import { database } from "../lib/db";
import { answerQuestion } from "../lib/chat";
import { emptyContext } from "../lib/conversation";

loadEnvConfig(process.cwd());
delete process.env.DeepSeek_API;

async function sweep() {
  const db = database("librarian");
  const books = await db.query(`
    SELECT b.id, b.title,b.description, b.price, b.is_sellable,
           count(*) FILTER (WHERE c.status='available')::int AS available
    FROM books b LEFT JOIN book_copies c ON c.book_id=b.id
    GROUP BY b.id ORDER BY b.id`);
  const products = await db.query("SELECT * FROM products ORDER BY id");
  if (!books.rowCount || !products.rowCount) throw Error("Run against a populated demonstration database");
  let passed = 0;
  let total = 0;
  function check(ok: boolean, label: string) {
    total++;
    if (ok) passed++;
    else console.error("FAIL", label);
  }

  for (const b of books.rows) {
    const name = translatedTitle(b.title);
    const localized = await answerQuestion(emptyContext(), `وين كتاب ${name}؟`);
    const results = await searchBooks(name);
    check(
      results.some((book) => book.id === b.id) &&
        localized.books[0]?.id === b.id &&
        localized.answer.includes(name) &&
        /[\u0600-\u06ff]/.test(arabic(b.description ?? "")),
      "Arabic title " + b.id,
    );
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
    if (p.name_ar) {
      const arabic = await answerQuestion(emptyContext(), `وين أحصل ${p.name_ar}؟`);
      check(
        arabic.products?.[0]?.id === p.id &&
          arabic.answer.includes(p.name_ar) &&
          arabic.answer.includes(p.price) &&
          arabic.answer.includes(p.location),
        "Arabic product " + p.id,
      );
    }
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
  const catalog = products.rows;
  const questions: [string, RegExp, string?, number?][] = [
    ["عندكم أقلام حبر أزرق؟", / pen\b/i, "Blue"],
    ["أبغى دفتر أسود بسعر أقل من ٢٠ ريال.", /notebook/i, "Black", 20],
    ["وين أحصل أدوات الرسم الهندسي؟", /geometry/i],
    ["Show me affordable sketchbooks.", /sketchbook/i],
    ["Is there a scientific calculator below ٧٠ SAR?", /scientific calculator/i, undefined, 70],
    ["وش عندكم من المقالم الوردية؟", /pencil case/i, "Pink"],
    ["عندكم أقلام رصاص ميكانيكية؟", /mechanical pencil/i],
    ["I need a green permanent marker", /permanent marker/i, "Green"],
    ["أحتاج خرامة ورق زرقاء", /hole punch/i, "Blue"],
    ["Any colored pencils?", /colored pencil/i],
    ["أبي ألوان شمع", /crayon/i],
    ["Got any A3 printer paper?", /a3 printer paper/i],
    ["Where do I get a red stapler?", /stapler/i, "Red"],
    ["عندكم فواصل كتب؟", /bookmark/i],
    ["أدور على فرش رسم", /brushes/i],
    ["Do you have scissors for under 10 riyals?", /scissors/i, undefined, 10],
    ["أبي دفتر مقاس A5", /a5 notebook/i],
    ["I need a pencil case below 20 SAR", /pencil case/i, undefined, 20],
    ["وين ألقى صمغ؟", /glue/i],
  ];
  for (const [q, pattern, shade, max] of questions) {
    const r = await answerQuestion(emptyContext(), q);
    const items = r.products ?? [];
    check(
      !!items.length &&
        items.every(
          (p, i) =>
            pattern.test(p.name) &&
            (!shade || p.shade === shade) &&
            (!max || Number(p.price) < max) &&
            r.answer.includes(p.price) &&
            r.answer.includes(p.location) &&
            catalog.some((row) => row.id === p.id && row.stock === p.stock && row.price === p.price) &&
            (!q.includes("affordable") || !i || Number(items[i - 1].price) <= Number(p.price)),
        ),
      q + " " + items.map((p) => p.name).join(","),
    );
  }
  for (const q of ["What stationery do I need for university?", "وش أحتاج للجامعة؟"]) {
    const r = await answerQuestion(emptyContext(), q);
    check(
      ["notebook", " pen", "highlighter", "folder"].every((word) =>
        r.products?.some((p) => p.stock && p.name.toLowerCase().includes(word)),
      ) && r.answer.includes((r.products ?? []).reduce((sum, p) => sum + Number(p.price), 0).toFixed(2)),
      q,
    );
  }
  const initial = await answerQuestion(emptyContext(), "أبغى دفتر أسود بسعر أقل من ٢٠ ريال.");
  for (const q of ["إيش الألوان المتوفرة من هذا المنتج؟", "Which other colors are in stock?"]) {
    const r = await answerQuestion(initial.context, q);
    const expected = catalog.filter(
      (p) => p.family === initial.products?.[0].family && p.stock > 0 && p.shade,
    );
    check(
      expected.length > 1 &&
        expected.length === r.products?.length &&
        expected.every((p) => r.products?.some((item) => item.id === p.id)),
      q,
    );
  }
  console.log({ passed, total, books: books.rowCount, products: products.rowCount });
  if (passed !== total) process.exitCode = 1;
}
sweep().finally(() => Promise.all([database("librarian").end(), database("public").end()]));
