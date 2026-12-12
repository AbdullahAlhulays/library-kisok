// Exercise the real production UI without making sales or writing any customer data.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
await mkdir("reports", { recursive: true });
const base = process.argv[2] || "http://127.0.0.1:3000";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, hasTouch: true });
page.setDefaultTimeout(10000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const button = (name) => page.getByRole("button", { name, exact: true });
const shot = async (name) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: "reports/" + name + ".png" });
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll("dialog[open]")].every((d) => d.scrollWidth <= d.clientWidth + 1),
    ),
    name + " overflow",
  );
};
try {
  await page.goto(base);
  await page.waitForSelector(".library-scene[data-cover-ids]");
  await button("Stationery").click();
  await page.getByText("Palm A5 Notebook", { exact: true }).waitFor();
  assert.equal(await page.locator(".studio-item").count(), 20);
  await shot("expanded");
  await button("Show more").click();
  assert.equal(await page.locator(".studio-item").count(), 40);
  await page.locator("dialog .language").click();
  await page.waitForSelector("html[dir=rtl][lang=ar]", { state: "attached" });
  await button("أدوات هندسية").click();
  await shot("studio-ar");
  await button("الكل").click();
  await page.getByLabel("البحث في القرطاسية").fill("دفتر أسود");
  await page.getByText("دفتر أطلس A5 · أسود", { exact: true }).click();
  await button("أزرق").click();
  await page.getByRole("heading", { name: "دفتر أطلس A5 · أزرق" }).waitFor();
  await shot("atlas-ar");
  await button("إغلاق القرطاسية").click();
  await page.reload();
  await page.waitForSelector("html[dir=rtl] .library-scene[data-cover-ids]");
  await shot("library-ar");
  await button("ابحث عن كتاب").click();
  await page.getByLabel("البحث في الكتب").fill("الشفرة النظيفة");
  await button("عرض الشفرة النظيفة").click();
  await page.getByText("البرمجة", { exact: true }).first().waitFor();
  await shot("book-ar");
  await button("إغلاق تفاصيل الكتاب").click();
  await button("اسأل المكتبة").click();
  await page.locator("textarea").fill("أبغى دفتر أسود بسعر أقل من ٢٠ ريال.");
  await button("إرسال").click();
  await page.locator(".chat-product").first().waitFor();
  await shot("assistant-ar");
  await button("إغلاق مساعد المكتبة").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile-ar");
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const overlap = await page.evaluate(() => {
      const controls = [
        ...document.querySelectorAll(
          ".library-header a,.library-header button,.library-footer button,.assistant-toggle",
        ),
      ];
      return controls.some((a, i) => {
        const r = a.getBoundingClientRect();
        return (
          r.left < 0 ||
          r.right > innerWidth ||
          controls.slice(i + 1).some((b) => {
            const s = b.getBoundingClientRect();
            return r.left < s.right && r.right > s.left && r.top < s.bottom && r.bottom > s.top;
          })
        );
      });
    });
    assert.ok(!overlap, "Overlapping controls at " + width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await button("القرطاسية").tap();
  await page.getByText("دفتر بالم A5", { exact: true }).waitFor();
  await shot("supplies-ar");
  await page.getByText("دفتر بالم A5", { exact: true }).tap();
  await page.getByRole("link", { name: /شراء/ }).tap();
  await button("المتابعة للدفع").click();
  assert.match(await page.getByLabel("الاسم الكامل").evaluate((el) => el.validationMessage), /مطلوب/);
  await page.getByLabel("الاسم الكامل").fill("زائر المكتبة");
  await page.getByLabel("البريد الإلكتروني").fill("demo@example.invalid");
  await page.getByLabel("رقم الجوال", { exact: true }).fill("٠٥٠٠٠٠١١٢٣");
  await page.getByLabel("العنوان", { exact: true }).fill("الرياض");
  await button("المتابعة للدفع").click();
  await page.getByText("مدى", { exact: true }).waitFor();
  await page.locator(".checkout-header .language").click();
  await button("Edit information").click();
  assert.equal(await page.getByLabel("Full name").inputValue(), "زائر المكتبة");
  await button("End visit").click();
  await page.waitForURL(base + "/");
  assert.deepEqual(errors, []);
  console.log(
    "PASS translation, persistence, RTL, shelf pagination, variants, book search, Arabic chat, checkout, Arabic numerals, retained form and visit reset",
  );
} catch (error) {
  console.log((await page.locator("body").innerText()).slice(-600));
  await page.screenshot({ path: "reports/problem.png" });
  throw error;
} finally {
  await browser.close();
}
