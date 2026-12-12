// Written after cf198dc. Public assistant results are graded against separate
// staff-side fixture reads. No staff data is passed to the assistant.
import { loadEnvConfig } from "@next/env";
import { writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { answerQuestion, type ChatAnswer } from "../lib/chat";
import { emptyContext } from "../lib/conversation";
import { database } from "../lib/db";
loadEnvConfig(process.cwd());
delete process.env.DeepSeek_API;

type Test = [string, string, string?];
const tests: Test[] = [
  ["لو سمحت وش عندكم عن قواعد البيانات؟", "book:Database Systems"],
  ["ودي بكتب عن الذكاء الاصطناعي", "book:Artificial Intelligence Foundations"],
  ["عطني كتب برمجة للاستعارة", "genre:Programming", "browse"],
  ["الكتاب الثاني وين مكانه؟", "second", "browse"],
  ["Who published that one?", "same", "browse"],
  ["رشح لي كتابين عن الرياضيات", "genre:Mathematics:2"],
  ["شي متاح عن العلوم تحت ٨٠ ريال", "genre:Science::80"],
  ["هل عندكم كتب عن الفلك", "book:A Brief History of Astronomy"],
  ["وين القى كتاب كلين كود", "book:Clean Code"],
  ["وش سعر كتاب Designing Greener Buildings", "book:Designing Greener Buildings"],
  ["اسم مؤلف كتاب The Last Olive Tree لو سمحت", "book:The Last Olive Tree"],
  ["Can you locate Ditributed Systems Made Clear for me?", "book:Distributed Systems Made Clear"],
  ["Practicl TypeScript", "book:Practical TypeScript"],
  ["Who wrote The Geomtry Handbook?", "book:The Geometry Handbook"],
  ["Can you suggest three available books on programming?", "genre:Programming:3"],
  ["I like Clean Code. Find similar titles", "similar:Clean Code"],
  ["Where do I pick up A Journey Through History?", "book:A Journey Through History"],
  ["Could I get the price for Stories Along the Coast?", "book:Stories Along the Coast"],
  ["How many titles are in the library now?", "total"],
  ["وينه؟", "clarify"],
  ["Is this one available today?", "clarify"],
  ["Where's the fourth one?", "clarify"],
  ["وش سعره بالله؟", "clarify"],
  ["ابي كتاب اسمه غيوم المريخ البنفسجية", "empty"],
  ["Does your library have The Glacier of Zorbax?", "empty"],
  ["شلون احجز كتاب للأسبوع الجاي؟", "policy"],
  ["كم يوم اقدر استعير كتب؟", "policy"],
  ["How do I reserve a book for tomorrow?", "policy"],
  ["كيف استخدم الجهاز هنا؟", "help"],
  ["Can you explain the self service kiosk?", "help"],
  ["أبي قلم حبر أزرق لو تكرمت", "item:Tide Blue Gel Pen"],
  ["ابغى مسطرة وممحاة معي ٧ ريال", "set:Clear Metric Ruler,Cloud White Eraser"],
  ["أبغى قلم ودفتر ما يتعدى ٢٠ ريال", "set:Orbit Ballpoint Pen · Blue,Arc A6 Pocket Notebook · Blue"],
  ["احتاج قلم اسود ومسطرة بحدود ١٢ ريال", "set:Orbit Ballpoint Pen · Black,Clear Metric Ruler"],
  ["وش تنصحني فيه للرسم بميزانية ٣٥ ريال؟", "item:Coast Sketchbook"],
  ["ابي أرخص شي عندكم من القرطاسية", "item:Cloud White Eraser"],
  ["عندك ورق للطباعة مقاس A4 ؟", "item:Bright A4 Printer Paper"],
  ["وين أحصل هايلايتر أصفر؟", "item:Glow Highlighter · Yellow"],
  ["عندكم دفتر رسم؟", "item:Coast Sketchbook", "art"],
  ["بكم؟", "item:Coast Sketchbook", "art"],
  ["ابي اشوف الاقلام المتوفرة", "pens", "pens"],
  ["عطني الثاني", "second", "pens"],
  ["كم سعره بالريال؟", "same", "pens"],
  ["كم باقي من طقم الفحم؟", "item:Charcoal Drawing Kit"],
  ["أبي ممحاة ومبراة بأقل من ٧ ريال", "budget"],
  ["What is the cheapest in-stock art supply?", "item:Melt Wax Crayons 12"],
  ["I need a pen plus an eraser for under 8 riyals", "set:Orbit Ballpoint Pen · Blue,Cloud White Eraser"],
  [
    "Could I get a pencil and a sharpener within SAR 15?",
    "set:Dune Graphite Pencils,Brass Pencil Sharpener",
  ],
  ["Do you sell highliters by any chance?", "item:Citrus Highlighters"],
  ["Where can I find your noteboks?", "item:Palm A5 Notebook"],
  ["How much for three gel pens in total?", "units:Tide Blue Gel Pen:3"],
  ["I need four rulers under SAR 20.", "units:Clear Metric Ruler:4"],
  ["I only have 4 SAR for a ring binder", "empty"],
  ["Please show art supplies in stock below 39 SAR", "item:Coast Sketchbook"],
  ["Is the drawing charcoal sold out?", "item:Charcoal Drawing Kit"],
  ["Do you stock unicorn glitter glue?", "empty"],
  ["Show writing supplies under 9 SAR excluding pencils", "writing"],
  [
    "Can I get sticky notes and a black pen for 14 SAR?",
    "set:Tile Sticky Notes · Pink,Orbit Ballpoint Pen · Black",
  ],
  ["What stationery costs less than 5 SAR?", "cheap"],
  ["Any folders in stock? I need one for A4 sheets", "item:Sand A4 Folder"],
];

async function main() {
  const db = database("librarian");
  const books = (
    await db.query(`SELECT b.*,p.name AS publisher,
    (SELECT array_agg(first_name||' '||last_name) FROM authors a JOIN book_authors ba ON ba.author_id=a.id WHERE ba.book_id=b.id) writers,
    (SELECT count(*)::int FROM book_copies c WHERE c.book_id=b.id AND status='available') available
    FROM books b LEFT JOIN publishers p ON p.id=b.publisher_id`)
  ).rows;
  const products = (await db.query("SELECT * FROM products")).rows;
  const threads = new Map<string, ChatAnswer>();
  const scores = [];
  for (const [q, rule, thread] of tests) {
    const prior = thread ? threads.get(thread) : undefined;
    const r = await answerQuestion(prior?.context ?? emptyContext(), q);
    if (thread) threads.set(thread, r);
    const [kind, target, n, max] = rule.split(":");
    const items = r.products ?? [],
      picks = r.books;
    const names = items.map((p) => p.name).sort();
    let passed = true;
    try {
      if (/[\u0600-\u06ff]/.test(q)) assert.match(r.answer, /[\u0600-\u06ff]/);
      for (const p of items) {
        const actual = products.find((x) => x.id === p.id);
        assert.deepEqual(p, actual);
        for (const field of [(/[؀-ۿ]/.test(q) && p.name_ar) || p.name, p.price, p.location])
          assert.ok(r.answer.includes(field));
        assert.match(r.answer, p.stock ? new RegExp(p.stock + " (in stock|متوفر)") : /نفد|out of stock/i);
      }
      for (const b of picks) {
        const actual = books.find((x) => x.id === b.id);
        assert.equal(b.title, actual.title);
        assert.equal(b.available_count, actual.available);
        assert.equal(b.price, actual.price);
        assert.equal(b.publisher, actual.publisher);
        assert.deepEqual([...b.authors].sort(), (actual.writers ?? []).sort());
        assert.ok(r.answer.includes(b.title));
        if (b.is_sellable) assert.ok(r.answer.includes(actual.price));
        if (picks.length === 1) {
          const locations = await db.query(
            "SELECT row_number,column_number FROM shelves s JOIN book_copies c ON s.id=c.shelf_id WHERE book_id=$1 AND status='available'",
            [b.id],
          );
          for (const l of locations.rows)
            assert.match(
              r.answer,
              new RegExp("(Row |صف )" + l.row_number + "(, column | عمود )" + l.column_number),
            );
        }
      }
      switch (kind) {
        case "book":
          assert.equal(picks[0]?.title, target);
          break;
        case "genre":
          assert.ok(
            picks.length &&
              picks.every(
                (b) =>
                  b.genre === target &&
                  b.available_count > 0 &&
                  (!max || +b.price <= +max) &&
                  (!q.includes("للاستعارة") || b.is_borrowable),
              ),
          );
          if (n) assert.equal(picks.length, +n);
          break;
        case "similar":
          assert.ok(
            picks.length &&
              picks.every(
                (b) =>
                  b.title !== target &&
                  b.genre === books.find((x) => x.title === target).genre &&
                  b.available_count,
              ),
          );
          break;
        case "total":
          assert.ok(r.answer.includes(books.length + " titles"));
          break;
        case "clarify":
          assert.ok(!items.length && !picks.length);
          assert.match(r.answer, /which|تقصد|number|position/i);
          break;
        case "empty":
          assert.ok(!items.length && !picks.length);
          assert.match(r.answer, /no match|لم اجد|لم أجد/i);
          break;
        case "help":
          assert.match(r.answer, /browse|افتح/i);
          break;
        case "policy":
          assert.match(r.answer, /1–3|ثلاثة/);
          break;
        case "item":
        case "set":
        case "units": {
          if (kind === "set") assert.deepEqual(names, target.split(",").sort());
          else assert.equal(items[0]?.name, target);
          if (kind !== "item")
            assert.ok(
              r.answer.includes(
                (
                  (kind === "units" ? items.slice(0, 1) : items).reduce(
                    (sum, p) => sum + Number(p.price),
                    0,
                  ) * Number(n || 1)
                ).toFixed(2) + " SAR",
              ),
            );
          break;
        }
        case "budget":
          assert.ok(!items.length);
          assert.match(r.answer, /ميزانية|شروط/);
          break;
        case "second":
        case "same": {
          const index = kind === "second" ? 1 : 0;
          const expected = prior!.products?.[index]?.name ?? prior!.books[index]?.title;
          assert.ok(expected);
          assert.equal(items[0]?.name ?? picks[0]?.title, expected);
          if (q.includes("published")) assert.ok(r.answer.includes(picks[0].publisher!));
          break;
        }
        case "cheap":
        case "pens":
        case "writing":
          assert.deepEqual(
            names,
            products
              .filter((p) =>
                kind === "cheap"
                  ? +p.price < 5
                  : kind === "pens"
                    ? / pen(?: ·|$)/i.test(p.name) && p.stock
                    : p.category === "Writing" && Number(p.price) < 9 && !/pencil/i.test(p.name),
              )
              .sort((a, b) => a.id - b.id)
              .slice(0, 5)
              .map((p) => p.name)
              .sort(),
          );
          break;
        default:
          throw Error("Unknown rule");
      }
    } catch (e) {
      passed = false;
      console.log("MISS", q, r.answer.slice(0, 95), String(e).slice(0, 160));
    }
    scores.push({ q, rule, passed });
  }
  await mkdir("reports", { recursive: true });
  await writeFile("reports/field.json", JSON.stringify(scores, null, 2));
  console.log("Field", scores.filter((x) => x.passed).length, "/", scores.length);
  if (scores.some((x) => !x.passed)) process.exitCode = 1;
}
main().finally(() => Promise.all([database("public").end(), database("librarian").end()]));
