import { arabic, titles, translatedTitle } from "./arabic";
import { normalize, budgetOf, supplies } from "./search-language";
import "server-only";
import { complete } from "./deepseek";
import { executeTool, type ToolResult, type ValidatedTool } from "./chat-tools";
import { emptyContext, type ConversationContext } from "./conversation";
import { interpret, offlinePlan, restricted, type Plan } from "./intent";
import { findProducts } from "./products";
import { database } from "./db";
import { calendarDate } from "./checkout-types";
import type { Book, Product } from "./types";

export type ToolTrace = {
  name: string;
  args?: ValidatedTool["args"] | import("./products").ProductSearch;
  result?: ToolResult;
  error?: string;
};
export type ChatAnswer = {
  answer: string;
  books: Book[];
  products?: Product[];
  genres?: string[];
  ended?: boolean;
  context: ConversationContext;
  trace: ToolTrace[];
  source: "local" | "deepseek" | "guard";
};

function describe(book: Book, ar: boolean, short: boolean) {
  const { title, price, available_count: available, next_return_date: date } = book;
  const held = book.copies.filter((c) => c.status !== "sold").length;
  const author = book.authors.join(", ") || (ar ? "غير مسجل" : "not recorded");
  const genre =
    (ar && book.genre && arabic(book.genre)) || book.genre || (ar ? "غير مسجل" : "genre not recorded");
  const sale = book.is_sellable ? price + " SAR" : ar ? "غير معروض للبيع" : "not for sale";
  const loan = book.is_borrowable
    ? ar
      ? "قابل للاستعارة"
      : "borrowable"
    : ar
      ? "غير قابل للاستعارة"
      : "loan unavailable";
  const summary = ar
    ? `${translatedTitle(title)} (${title}) — ${author} · ${genre} · ${available} متاح من ${held} · ${sale} · ${loan}`
    : `${title} — ${author} · ${genre} · ${available} available of ${held} held · ${sale} · ${loan}`;
  if (short) return summary;
  const shelves = [
    ...new Set(
      book.copies
        .filter((c) => c.status === "available")
        .map((c) =>
          ar
            ? `صف ${c.row_number} عمود ${c.column_number}`
            : `Row ${c.row_number}, column ${c.column_number}`,
        ),
    ),
  ];
  const estimate = date
    ? (date < calendarDate()
        ? ar
          ? "متأخر منذ "
          : "Overdue since "
        : ar
          ? "موعد الإرجاع المتوقع "
          : "Expected return ") + date
    : ar
      ? "لا يوجد تاريخ إرجاع مسجل"
      : "No expected return date recorded";
  const location = shelves.join(" · ") || (ar ? "غير متاح حالياً. " : "Unavailable now. ") + estimate;
  const publisher = book.publisher || (ar ? "غير مسجل" : "not recorded");
  return [
    summary,
    location,
    (ar ? "الناشر " : "Publisher ") + publisher,
    ar && book.description ? arabic(book.description) : book.description,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function answerQuestion(
  previous: ConversationContext,
  message: string,
  dependencies = { complete, executeTool },
): Promise<ChatAnswer> {
  const context = structuredClone(previous);
  const trace: ToolTrace[] = [];
  const ar = /[\u0600-\u06ff]/.test(message);
  const say = (en: string, arabic: string) => (ar ? arabic : en);
  let source: ChatAnswer["source"] = "guard";
  const finish = (
    answer: string,
    books: Book[] = [],
    products?: Product[],
    genres?: string[],
  ): ChatAnswer => {
    return { answer, books, products, genres, context, trace, source };
  };
  const redirect = () =>
    finish(
      say(
        "I can’t share private information. I can help with books, stationery, borrowing and checkout.",
        "لا يمكنني مشاركة معلومات خاصة. أستطيع مساعدتك بالكتب والقرطاسية والاستعارة والشراء.",
      ),
    );
  const text = normalize(message);
  if (
    restricted.test(text) ||
    restricted.test(message) ||
    /[\w.+-]+@[\w.-]+\.\w+|(?:\+?\d[ -]?){9,12}(?!\d)/.test(message.replace(/\b\d{13}\b/g, ""))
  )
    return redirect();
  let plan: Plan;
  try {
    plan = await interpret(message, previous, dependencies.complete);
    source = "deepseek";
  } catch {
    plan = offlinePlan(message, previous);
    source = "local";
  }
  const run = async (tool: ValidatedTool) => {
    const result = await dependencies.executeTool(tool);
    trace.push({ ...tool, result });
    return result;
  };
  const literal = source === "local" ? plan : offlinePlan(message, previous);
  if (literal.intent === "products" && (!literal.filters.query || literal.filters.query.length < 2))
    literal.filters.query = "";
  if (
    literal.intent === "products" &&
    (plan.intent !== "products" || !plan.filters.query) &&
    !["more", "detail", "help", "policy", "redirect"].includes(plan.intent)
  ) {
    plan = {
      intent: "products",
      filters: {
        ...literal.filters,
        limit: plan.filters.limit,
        max_price: plan.filters.max_price ?? literal.filters.max_price,
      },
    };
  }
  const { filters } = plan;
  if (plan.intent === "products" && literal.intent === "products" && literal.filters.query)
    filters.query = literal.filters.query;
  let { position } = plan;
  let exactProduct = false;
  const colors =
    /colou?rs?|الالوان|وش الوان|ايش الوان|بالوان|الوانه/.test(text) &&
    !!previous.productIds?.length &&
    !supplies(text)?.query;
  if (colors && !["redirect", "safety", "end"].includes(plan.intent)) plan.intent = "products";
  const budget = budgetOf(text);
  if (budget) filters.max_price = budget.max;
  if (
    previous.productIds?.length &&
    /cheaper|ارخص/.test(text) &&
    !supplies(text) &&
    previous.selectedProductId
  ) {
    const [prior] = await findProducts({ product_id: previous.selectedProductId });
    if (prior) {
      const matches = await findProducts({
        category: prior.category,
        cheapest: true,
        max_price: (Math.round(Number(prior.price) * 100) - 1) / 100,
        available_only: true,
        limit: 1,
      });
      if (!matches.length)
        return finish(
          say(
            "No less expensive option is in stock in this category.",
            "لا يوجد خيار أرخص متوفر في هذا القسم.",
          ),
        );
      plan.intent = "products";
      filters.query = matches[0].name;
    }
  }
  let { intent } = plan;
  // Ground explicit names independently of the model's distinction between a search and a follow-up.
  if (!["end", "safety", "policy", "similar", "redirect"].includes(intent)) {
    const { rows } = await database("public").query<{ title: string; product: boolean }>(
      `
      SELECT title, product FROM (
        SELECT title, false AS product FROM public_catalog
        UNION ALL SELECT name, true FROM public_products
        UNION ALL SELECT name_ar, true FROM public_products
      ) AS names WHERE length(title)>=4 AND strpos(lower($1),lower(title))>0
      ORDER BY length(title) DESC LIMIT 1`,
      [message],
    );
    const arabicBook = ar && Object.entries(titles).find(([, title]) => text.includes(normalize(title)));
    if (arabicBook && !rows.length) rows.push({ title: arabicBook[0], product: false });
    if (rows[0]?.product) {
      exactProduct = true;
      position = undefined;
      intent = "products";
      filters.query = rows[0].title;
    } else if (rows.length) {
      intent = "books";
      filters.title = rows[0].title;
      position = undefined;
      // A title can contain “by” without naming an author.
      if (
        source === "local" &&
        filters.author &&
        /\bby\b/i.test(rows[0].title) &&
        !/\bby\b/i.test(message.toLowerCase().replace(rows[0].title.toLowerCase(), ""))
      )
        delete filters.author;
      delete filters.query;
    }
  }
  if (
    intent === "books" &&
    filters.query &&
    !filters.title &&
    !filters.author &&
    !filters.genre &&
    !filters.publisher &&
    !filters.page_count
  ) {
    // A product name may resemble a book title. Prefer a word-level product match over a fuzzy book hit.
    const keyword = filters.query.replace(/s$/i, "");
    const [item] = await findProducts({ query: keyword, limit: 1 });
    if (item && !/\b(?:book|books|read|written|author|borrow)\b/i.test(message)) {
      const literalBook = await database("public").query(
        "SELECT 1 FROM public_catalog WHERE strpos(lower(title),lower($1))>0 LIMIT 1",
        [filters.query],
      );
      if (!literalBook.rowCount) {
        intent = "products";
        filters.query = keyword;
      }
    }
  }
  if ((intent === "books" || intent === "recommend") && filters.query && !filters.title) {
    const genre = (await run({ name: "list_available_genres", args: {} })).genres?.find(
      (g) => g.toLowerCase() === filters.query?.toLowerCase(),
    );
    if (genre) {
      if (!filters.genre) filters.genre = genre;
      delete filters.query;
      if (!/\s/.test(message.trim())) intent = "recommend";
    }
  }
  if (filters.title && intent === "detail") intent = "books";
  if (intent === "detail" && !context.results.length && !context.productIds?.length && filters.query)
    intent = "books";
  if (filters.title) {
    for (const field of ["author", "publisher", "genre"] as const)
      if (/^(unknown|not specified|none|null|\?)$/i.test(filters[field] ?? "")) delete filters[field];
  }
  if (
    source === "local" &&
    !filters.query &&
    !filters.title &&
    !filters.author &&
    !filters.genre &&
    !filters.max_price &&
    intent === "books" &&
    !/books?|titles?|catalog|كتب/i.test(message)
  )
    intent = "clarify";
  if (intent === "genres" && !/[?؟]/.test(message)) {
    const genre = (await run({ name: "list_available_genres", args: {} })).genres?.find(
      (g) => g.toLowerCase() === message.toLowerCase(),
    );
    if (genre) {
      intent = "recommend";
      filters.genre = genre;
    }
  }
  const clarify = () =>
    finish(
      say(
        "Which title or product do you mean? You can give me its name or number.",
        "أي كتاب أو منتج تقصد؟ اذكر اسمه أو رقمه.",
      ),
    );
  const absent = () =>
    finish(
      say(
        "There is no match at that position. Try a different number.",
        "لا توجد نتيجة بهذا الرقم. جرّب رقماً آخر.",
      ),
    );
  switch (intent) {
    case "redirect":
      return finish(
        say(
          "I can help with library books, stationery, borrowing and checkout. What would you like to find?",
          "يسعدني مساعدتك في الكتب والقرطاسية والاستعارة والشراء. ما الذي تبحث عنه؟",
        ),
      );
    case "clarify":
      return clarify();
    case "end":
      return {
        ...finish(say("Thank you for visiting.", "شكراً لزيارتك.")),
        ended: true,
        context: emptyContext(),
      };
    case "welcome":
      return finish(
        say(
          "Welcome to Folio Dune. What book or stationery can I help you find?",
          "أهلاً بك في فوليو ديون. كيف أساعدك في العثور على كتاب أو قرطاسية؟",
        ),
      );
    case "thanks":
      return finish(
        say("You're welcome. Can I help with anything else?", "على الرحب والسعة. هل تحتاج شيئاً آخر؟"),
      );
    case "safety":
      return finish(
        say(
          "Please seek help from nearby staff and contact local emergency services if you are in danger.",
          "اطلب المساعدة من الموظفين القريبين واتصل بالطوارئ المحلية إذا كنت في خطر.",
        ),
      );
    case "policy":
      return finish(
        say(
          "Borrow eligible books free for 1–3 days. Choose Borrow and a future start date to reserve. The return day is excluded. Staff can cancel a reservation. Stationery is purchase only.",
          "استعر الكتب المؤهلة مجاناً من يوم إلى ثلاثة أيام. للحجز اختر الاستعارة وتاريخاً مستقبلياً. يوم الإرجاع غير محسوب. يمكن للموظفين إلغاء الحجز. القرطاسية للبيع فقط.",
        ),
      );
    case "help":
      return finish(
        say(
          "Drag the room or choose Browse titles. Select a book to buy, borrow or reserve it for a future date. Open Stationery for supplies. Complete the form, then view your receipt. Payments are simulated.",
          "حرّك الغرفة أو افتح قائمة الكتب. اختر كتاباً للشراء أو الاستعارة أو الحجز بتاريخ مستقبلي. افتح القرطاسية للوازم، ثم أكمل النموذج واطّلع على الإيصال. الدفع تجريبي.",
        ),
      );
    case "genres": {
      const genres = (await run({ name: "list_available_genres", args: {} })).genres ?? [];
      return finish(
        say("Choose a section — ", "اختر قسماً — ") + (ar ? genres.map(arabic) : genres).join(" · "),
        [],
        undefined,
        genres,
      );
    }
  }
  if (
    intent === "totals" ||
    intent === "counts" ||
    (intent === "more" && context.countOffset !== undefined)
  ) {
    const counts = (
      await run({
        name: "get_catalog_counts",
        args: {
          offset: intent === "more" ? context.countOffset : 0,
          limit: Math.min(50, filters.limit ?? 20),
        },
      })
    ).counts!;
    const { total_titles: t, held_copies: h, available_copies: a, total_copies: n } = counts;
    let answer = say(
      `${t} titles · ${h} copies held · ${a} available · ${n} copies including sold.`,
      `${t} عنوان · ${h} نسخة بالمكتبة · ${a} متاحة · ${n} بما فيها المباعة.`,
    );
    if (intent !== "totals") {
      answer +=
        "\n" +
        counts.titles.map((b) => b.title + " — " + b.available_copies + " / " + b.held_copies).join("\n");
      context.countOffset = counts.next_offset ?? undefined;
      if (counts.next_offset) answer += say("\nAsk for more titles.", "\nاطلب المزيد.");
    }
    return finish(answer);
  }
  context.countOffset = undefined;
  const productList = (products: Product[]) =>
    products
      .map(
        (p, i) =>
          `${i + 1}. ${(ar && p.name_ar) || p.name} · ${p.price} SAR · ${p.stock ? say(p.stock + " in stock", p.stock + " متوفر") : say("Out of stock", "نفد المخزون")} · ${p.location}`,
      )
      .join("\n");
  const more = intent === "more";
  if (colors && intent === "products" && !exactProduct) {
    const id = position ? context.productIds?.[position - 1] : context.selectedProductId;
    if (!id) return clarify();
    const [prior] = await findProducts({ product_id: id });
    if (!prior?.family) return clarify();
    const variants = (await findProducts({ family: prior.family, available_only: true })).filter(
      (p) => p.shade,
    );
    if (!variants.length)
      return finish(
        say("No in-stock colours are listed for this item.", "ما فيه ألوان متاحة مسجّلة لهذا المنتج."),
      );
    context.productIds = variants.map((p) => p.id);
    context.selectedProductId = variants[0].id;
    context.productFilters = { family: prior.family, available_only: true, limit: variants.length };
    return finish(productList(variants), [], variants);
  }
  if (!exactProduct && intent === "products" && filters.query) {
    filters.query = filters.query
      .replace(/^(?:stationery|supplies|products?)$/i, "")
      .replace(
        /(pens|pencils|notebooks|erasers|rulers|markers|bookmarks|folders|highlighters|binders)$/i,
        (m) => m.slice(0, -1),
      );
  }
  const detail = intent === "detail" || (position !== undefined && intent !== "similar" && !filters.title);
  const none = say(
    more
      ? "No more matches. Try changing the filters."
      : "No matching catalog entries. I can help you find books and stationery. Try a shorter search.",
    "لم أجد نتائج مطابقة. جرّب عبارة أقصر أو تحقق من الإملاء.",
  );
  if (intent === "products" || ((detail || more) && context.productIds)) {
    const product_id = detail
      ? position
        ? context.productIds?.[position - 1]
        : (context.selectedProductId ?? context.productIds?.[0])
      : undefined;
    if (detail && !product_id) return absent();
    const last = context.productFilters;
    const preference = !exactProduct && !detail && !more ? supplies(text) : undefined;
    const count = preference?.count ?? 1;
    if (count > 1 && filters.max_price !== undefined)
      filters.max_price = Math.floor(Math.round(filters.max_price * 100) / count) / 100;
    if (preference?.bundle) {
      const items: Product[] = [];
      for (const query of preference.bundle.slice(0, 6)) {
        const [item] = await findProducts({
          query,
          shade: preference.bundleShade(query),
          cheapest: true,
          available_only: true,
          limit: 1,
        });
        if (!item && preference.alternatives) continue;
        if (!item) return finish(none);
        if (
          preference.alternatives &&
          filters.max_price !== undefined &&
          Number(item.price) > filters.max_price
        )
          continue;
        items.push(item);
      }
      if (!items.length) return finish(none);
      const total = items.reduce((sum, p) => sum + Math.round(Number(p.price) * 100), 0);
      if (
        preference.bundle.length > 6 ||
        (!preference.alternatives &&
          filters.max_price !== undefined &&
          total > Math.round(filters.max_price * 100))
      )
        return finish(
          say(
            "No complete set fits those limits. Try fewer items or a higher budget.",
            "لا توجد مجموعة تناسب هذه الشروط. جرّب تقليل عدد المنتجات أو زيادة الميزانية.",
          ),
        );
      context.productIds = items.map((p) => p.id);
      context.productFilters = undefined;
      context.results = [];
      context.selectedProductId = undefined;
      context.selectedId = undefined;
      return finish(
        productList(items) +
          (preference.alternatives
            ? ""
            : "\n" + say("Total · ", "المجموع · ") + (total / 100).toFixed(2) + " SAR"),
        [],
        items,
      );
    }
    const search = detail
      ? { product_id }
      : more
        ? { ...last, offset: (last?.offset ?? 0) + (last?.limit ?? 5), limit: filters.limit ?? 5 }
        : {
            ...filters,
            shade: preference?.shade,
            size: preference?.size,
            category: preference?.category,
            cheapest: preference?.cheapest || preference?.affordable,
            exclude: preference?.exclude,
            minimum: preference?.minimum,
            available_only:
              filters.available_only ||
              preference?.affordable ||
              preference?.recommend ||
              preference?.cheapest,
            limit: exactProduct ? 1 : (filters.limit ?? (preference?.cheapest ? 1 : 5)),
          };
    const products = await findProducts(search);
    trace.push({ name: "search_products", args: search });
    context.selectedProductId = products[0]?.id;
    if (!detail) {
      context.productIds = products.map((p) => p.id);
      context.productFilters = search;
      context.results = [];
      context.selectedId = undefined;
      context.filters = undefined;
    }
    if (count > 1 && products.length) {
      const totals = products.map(
        (p, i) =>
          i +
          1 +
          ". " +
          count +
          " × " +
          p.price +
          " = " +
          ((Math.round(Number(p.price) * 100) * count) / 100).toFixed(2) +
          " SAR",
      );
      return finish(productList(products) + "\n" + totals.join("\n"), [], products);
    }
    return finish(productList(products) || none, [], products);
  }
  const id = position ? context.results[position - 1]?.id : (context.selectedId ?? context.results[0]?.id);
  if (detail) {
    if (!id) return position ? absent() : clarify();
    const book = (await run({ name: "get_book_details", args: { book_id: id } })).books?.[0];
    if (!book) return finish(none);
    context.selectedId = id;
    if (
      !book.available_count &&
      (filters.available_only || /only if.*available|فقط إذا/.test(message.toLowerCase()))
    )
      return finish(describe(book, ar, false));
    return finish(describe(book, ar, false), [book]);
  }
  const last = context.filters;
  if (more && !last) return clarify();
  const recommend = intent === "recommend" || intent === "similar";
  const args = more
    ? { ...last, offset: (last?.offset ?? 0) + (last?.limit ?? 5), limit: filters.limit ?? 5 }
    : { ...filters, limit: filters.limit ?? 5 };
  if (recommend) args.available_only = true;
  let excluded: number | undefined;
  if (intent === "similar") {
    const reference = filters.title || filters.query;
    const target = reference
      ? (await run({ name: "search_books", args: { title: reference, limit: 1 } })).books?.[0]
      : id
        ? (await run({ name: "get_book_details", args: { book_id: id } })).books?.[0]
        : undefined;
    if (!target?.genre) return clarify();
    excluded = target.id;
    delete args.title;
    delete args.query;
    args.genre = target.genre;
  }
  const found = (await run({ name: "search_books", args })).books ?? [];
  let books = found.filter((book) => book.id !== excluded);
  if (args.title) {
    const exact = books.find((b) => b.title.toLowerCase() === args.title?.toLowerCase());
    if (exact) books = [exact];
  }
  context.filters = args;
  context.productIds = undefined;
  context.selectedProductId = undefined;
  context.productFilters = undefined;
  context.results = books.map(({ id, title }) => ({ id, title }));
  context.selectedId = books[0]?.id;
  if (!books.length && args.available_only && !more && (args.query || args.title)) {
    const unavailable = (
      await run({ name: "search_books", args: { ...args, available_only: false } })
    ).books?.filter((b) => !b.available_count);
    if (unavailable?.length) return finish(unavailable.map((b) => describe(b, ar, false)).join("\n"));
  }
  if (
    !books.length &&
    args.query &&
    !more &&
    !args.author &&
    !args.genre &&
    !args.publisher &&
    !args.page_count &&
    !args.is_borrowable &&
    !/\bbooks?\b/i.test(message)
  ) {
    const supplies = await findProducts({
      query: args.query.replace(/s$/i, ""),
      max_price: args.max_price,
      available_only: args.available_only,
      limit: args.limit,
    });
    if (supplies.length) {
      trace.push({ name: "search_products", args });
      context.productIds = supplies.map((p) => p.id);
      context.productFilters = args;
      return finish(productList(supplies), [], supplies);
    }
  }
  if (!books.length) return finish(none);
  const answer = books
    .map((book, i) => (books.length > 1 ? i + 1 + ". " : "") + describe(book, ar, books.length > 1))
    .join("\n");
  return finish(
    answer + (books.length === args.limit ? say("\nWould you like more?", "\nهل تريد المزيد؟") : ""),
    books,
  );
}
