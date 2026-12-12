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

export const shades: Record<string, string> = {
  Black: "أسود",
  Blue: "أزرق",
  Pink: "وردي",
  Green: "أخضر",
  Mint: "نعناعي",
  Orange: "برتقالي",
  Red: "أحمر",
  Purple: "بنفسجي",
  Yellow: "أصفر",
  White: "أبيض",
  Gold: "ذهبي",
  Silver: "فضي",
  Burgundy: "عنابي",
};
export function shadeOf(text: string) {
  return Object.entries(shades).find(
    ([en, ar]) =>
      text.split(" ").includes(en.toLowerCase()) ||
      text.includes(normalize(ar)) ||
      text.includes(normalize(ar).replace(/^ا/, "") + "اء"),
  )?.[0];
}
const vocabulary: [RegExp, string][] = [
  [/glitter|لامع/, "glitter"],
  [/scientific calculator|حاسب[هة] علمي/, "scientific calculator"],
  [/حاسب[هة]|calculat(?:or|er)/, "calculator"],
  [/مقلم|مقالم|pencil (?:case|pouch)/, "pencil case"],
  [/حامل اقلام|pen (?:cup|holder)/, "pen cup"],
  [/مشابك|binder clips/, "binder clips"],
  [/رصاص (?:الي|ميكانيكي)|mechanical pencil/, "mechanical pencil"],
  [/سنون|lead refill/, "lead refill"],
  [/الوان خشب|اقلام (?:ال)?تلوين|colou?red pencil/, "colored pencils"],
  [/شمع|crayons?/, "crayon"],
  [/دائم|permanent marker/, "permanent marker"],
  [/فرش|paint brush/, "paint brush"],
  [/اكريليك|acrylic/, "acrylic"],
  [/الوان مائي|watercolou?r/, "watercolour"],
  [/كانفس|canvas board/, "canvas board"],
  [/طلاء|دهان|\bpaints?\b/, "paint"],
  [/فرجار|برجل|compass/, "compass"],
  [/منقل[هة]|protractor/, "protractor"],
  [/مثلثات|set squares/, "set squares"],
  [/هندسي|هندس[هة]|geometry|geometric|drafting|technical drawing|engineering drawing/, "geometry"],
  [/دبابيس|staples/, "staples"],
  [/دباس|stapler/, "stapler"],
  [/خرام|hole punch/, "hole punch"],
  [/مقص|scissors/, "scissors"],
  [/شريط لاصق|tape/, "tape"],
  [/صمغ|غرا|لاصق ورق|glue|adhesive/, "glue"],
  [/منظم|document org/, "document organizer"],
  [/صيني[هة]|letter tray/, "letter tray"],
  [/فاصل|فواصل|book ?marks?/, "bookmark"],
  [/حامل كتب|book stand/, "book stand"],
  [/مصباح|reading light/, "reading light"],
  [/بطاقات|study cards|flash ?cards/, "study cards"],
  [/مفكر|journal/, "journal"],
  [/دفاتر رسم|كراس[هة] (?:ال)?رسم|كراسات رسم/, "sketchbook"],
  [/حبر جاف|ballpoints?/, "ballpoint"],
  [/حبر سائل|fountain pen/, "fountain pen"],
  [/تخطيط|fineliner/, "fineliner"],
  [/حبر جل|gel pens?|قلم جل/, "gel pen"],
  [
    /ورق (?:a[345] )?(?:ال|لل|ل)?(?:طباع[هة]|طابع[هة]|تصوير)|printer paper|printing paper|photocopy paper/,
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
  [/اقلام|قلم|\bpens?\b/, "pen"],
  [/ملف حلق|كلاسير|binders?/, "binder"],
  [/ملف|حافظ[هة]|folders?/, "folder"],
  [/فحم|charcoal/, "charcoal"],
  [/ورق|اوراق|\bpaper\b/, "paper"],
];

// Only fixed vocabulary can supply patterns. A mention in a description
// (e.g. a ruler that fits a pencil case) is not a product type.
export function productPattern(term: string) {
  if (!vocabulary.some(([, value]) => value === term)) return;
  return "(^| )" + term + "(s|es)?( |$)";
}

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
  const university = /للجامع[هة]|للطلاب|university|college/.test(main);
  const query = keyword(main);
  const shade = shadeOf(main);
  const size = /\b[ab][3456]\b/.exec(main)?.[0];
  const category = query ? undefined : sections.find(([pattern]) => pattern.test(main))?.[1];
  if (
    !query &&
    !university &&
    !category &&
    !/للمدرس[هة]|قرطاسي|مستلزمات|ادوات مدرس|stationery|supplies|\bproducts?\b/.test(main)
  )
    return;
  if (
    /\b(?:books?|novels?|author|genre|publisher)\b|كتاب عن|رواي[هة]/.test(main) &&
    !/bookmark|فاصل/.test(main)
  )
    return;
  const alternatives = /\s(?:or|او)\s/.test(main);
  const phrases = main.split(/\s+(?:and|or|او|plus|و)\s+|(?:\s+و)(?=قلم|دفتر|ممحا|مسطر|مبرا|ورق)/);
  const parts = phrases.map(keyword).filter((s): s is string => !!s);
  const bundle = university && !query ? ["notebook", "pen", "highlighter", "folder"] : [...new Set(parts)];
  const affordable = /affordable|اقتصادي|رخيص/.test(main);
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
    query,
    shade,
    size,
    affordable,
    bundleShade: (term: string) => shadeOf(phrases.find((p) => keyword(p) === term) ?? ""),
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
