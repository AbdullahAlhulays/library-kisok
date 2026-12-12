// Normalize the visitor's wording only. Catalog names, prices and counts always come from SQL.
export function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632))
    .replace(/[أإآ]/g, "ا")
    .replace(/[ـ\u064b-\u065f]/g, "")
    .replace(/٫/g, ".")
    .replace(/[،?؟!.,:;](?!\d)/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function budgetOf(text: string) {
  const cap =
    /(under|below|less than|cheaper than|at most|up to|no more than|within|budget(?: of)?|اقل من|تحت|بحدود|بحد اقصى|ما يتعدى|ميزانيتي|ما يزيد عن|حدي)\s*(?:sar\s*)?(\d+(?:\.\d+)?)(?:\s*(?:sar|riyals?|ريال|ر\.س))?/.exec(
      text,
    );
  const currency = /(\d+(?:\.\d+)?)\s*(?:sar|riyals?|ريال|ر\.س)/.exec(text);
  const amount = cap?.[2] ?? currency?.[1];
  if (!amount || Number(amount) > 99999999) return;
  const strict = cap && /^(under|below|less than|cheaper than|اقل من|تحت)$/.test(cap[1]);
  return {
    phrase: cap?.[0] ?? currency![0],
    max: Math.round(Number(amount) * 100) / 100 - (strict ? 0.01 : 0),
  };
}

const vocabulary: [RegExp, string][] = [
  [
    /ورق (?:a4 )?(?:ال|لل|ل)?(?:طباع[هة]|طابع[هة]|تصوير)|printer paper|printing paper|photocopy paper/,
    "printer paper",
  ],
  [/ورق (?:ال)?كتاب[هة]|writing paper|lined paper/, "writing paper"],
  [/ملاحظات لاصق|ستيكي نوت|اوراق لاصق|sticky notes?|post[- ]?its?/, "sticky notes"],
  [/دفتر (?:ال)?رسم|كراس[هة] رسم|سكتش|sketch ?(?:pad|book)s?/, "sketchbook"],
  [/نوت بوك|دفاتر|دفتر|كراس[هة]|notebooks?|noteboks?/, "notebook"],
  [/مبرا[ةيه]|براي[هة]|sharpen(?:er|ers|ing)/, "sharpener"],
  [/رصاص|pencils?|\bhb\b/, "pencil"],
  [/ممحا[هة]|استيك[هة]|مساح[هة]|erasers?|rubbers?/, "eraser"],
  [/مسطر[هة]|مساطر|rulers?/, "ruler"],
  [/هايلايتر|تحديد|تظليل|highligh?ters?|highliter|hilighters?/, "highlighter"],
  [/سبور[هة]|ماركر|whiteboard|markers?/, "marker"],
  [/(?:قلم|اقلام).{0,12}(?:اسود|سوداء)|black (?:ballpoint )?pens?|ballpoints?/, "black pen"],
  [/(?:اقلام|قلم).{0,12}(?:ازرق|زرقاء|جل)|حبر جل|gel pens?|blue pens?/, "blue gel pen"],
  [/اقلام|قلم|\bpens?\b/, "pen"],
  [/علام[هة] (?:للكتاب|كتاب)|فاصل|book ?marks?/, "bookmark"],
  [/ملف حلق|كلاسير|binders?/, "binder"],
  [/ملف|حافظ[هة]|folders?/, "folder"],
  [/الوان مائي|watercolou?rs?/, "watercolour"],
  [/فحم|charcoal/, "charcoal"],
  [/ورق|اوراق|\bpaper\b/, "paper"],
];

const sections: [RegExp, string][] = [
  [/للكتاب[هة]|ادوات (?:ال)?كتاب[هة]|writing (?:tools|supplies|instruments)/, "Writing"],
  [/رسم|فني[هة]|\bart\b|drawing|sketching|painting/, "Art"],
  [/تنظيم|organi[sz]ers?/, "Organizers"],
  [/\btools\b/, "Tools"],
];

export function supplies(text: string) {
  const exclusion = /(?:except|excluding|without|but (?:not|no)|غير|بدون|ما ابي|مو )\s*(.+)$/.exec(text);
  const main = text.replace(exclusion?.[0] ?? "\0", "").trim();
  const keyword = (s: string) => vocabulary.find(([pattern]) => pattern.test(s))?.[1];
  const query = keyword(main);
  const category = query ? undefined : sections.find(([pattern]) => pattern.test(main))?.[1];
  if (
    !query &&
    !category &&
    !/للمدرس[هة]|قرطاسي|مستلزمات|ادوات مدرس|stationery|supplies|\bproducts?\b/.test(main)
  )
    return;
  if (
    /\b(?:books?|novels?|author|genre|publisher)\b|كتاب عن|رواي[هة]/.test(main) &&
    !/bookmark|فاصل/.test(main)
  )
    return;
  // Avoid substituting a generic item for an unrecognised brand or variant.
  const variant = /(?:\b(?:purple|green|red|pink|gold|silver)\b|بنفسجي|اخضر|احمر)/.exec(main);
  const alternatives = /\s(?:or|او)\s/.test(main);
  const parts = main
    .split(/\s+(?:and|or|او|plus|و)\s+|(?:\s+و)(?=قلم|دفتر|ممحا|مسطر|مبرا|ورق)/)
    .map(keyword)
    .filter((s): s is string => !!s);
  const bundle = [...new Set(parts)];
  const cheapest = /cheap|least expensive|lowest|ارخص|اوفر/.test(main);
  const recommend = /recommend|suggest|pick|choose|رشح|تقترح|اقترح|تنصح|ابي شي/.test(main);
  const quantity = /(\d{1,3})\s*(?:units|pieces|in stock|حبات|قطع)/.exec(main);
  const units =
    /(?:^|\s)(\d{1,2}|two|three|four|five|six|ten)\s+(?:(?:black|blue|gel|رصاص) )?(?:pens?|pencils?|erasers?|notebooks?|rulers?|folders?|markers?|highlighters?|اقلام|دفاتر|مساطر)/.exec(
      main,
    )?.[1];
  const count = units
    ? Number(units) ||
      ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"].indexOf(units)
    : 1;
  return {
    count,
    alternatives,
    query: variant ? variant[0] + " " + (query ?? "") : query,
    category,
    cheapest,
    recommend,
    exclude: exclusion ? keyword(exclusion[1]) : undefined,
    bundle: bundle.length > 1 ? bundle : undefined,
    minimum: quantity ? Number(quantity[1]) : count > 1 ? count : undefined,
  };
}

export const topics: Record<string, string> = {
  بايثون: "python",
  باثيون: "python",
  البرمجة: "programming",
  برمجة: "programming",
  برمجه: "programming",
  علوم: "science",
  العلوم: "science",
  رياضيات: "mathematics",
  الرياضيات: "mathematics",
  الادب: "literature",
  ادب: "literature",
  بيئة: "environment",
  البيئة: "environment",
  ادارة: "business",
  اعمال: "business",
  الاعمال: "business",
  "قواعد البيانات": "database",
  "الذكاء الاصطناعي": "artificial intelligence",
  "ذكاء اصطناعي": "artificial intelligence",
  "علوم الحاسب": "computer science",
  شبكات: "networks",
  الشبكات: "networks",
  الفلك: "astronomy",
  الفضاء: "solar system",
  فضاء: "solar system",
  فلك: "astronomy",
  "الادب العربي": "arabic literature",
  احصاء: "statistics",
  الاحصاء: "statistics",
  الفيزياء: "physics",
  فيزياء: "physics",
  "كلين كود": "clean code",
  "بايثون البرمجة": "python programming",
};
