import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function testKiosk(base: string) {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await page.clock.install();
    await page.goto(base);
    const end = page.getByRole("button", { name: "End visit", exact: true });
    const open = page.getByRole("button", { name: "Ask the library", exact: true });
    await open.tap();
    const input = page.getByLabel("Your library question");
    await input.fill("Where is Python Programming?");
    await page.getByRole("button", { name: "Send", exact: true }).tap();
    await page.locator(".book-card").first().waitFor();
    const cookie = (await page.context().cookies()).find((c) => c.name === "kiosk_session")!;
    assert.ok(cookie);
    await page.getByLabel("Close library assistant").tap();
    const reset = page.waitForResponse((r) => r.request().method() === "DELETE");
    await end.tap();
    assert.equal((await reset).status(), 200);
    await page.waitForEvent("load");
    await open.tap();
    assert.equal(await page.getByRole("log").count(), 0);
    const replay = await fetch(base + "/api/chat", {
      method: "POST",
      headers: {
        Origin: base,
        Cookie: "kiosk_session=" + cookie.value,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message: "Who wrote it?" }),
    });
    assert.deepEqual((await replay.json()).books, []);
    await input.fill("Please forget this unfinished message");
    const timeout = page.waitForResponse((r) => r.request().method() === "DELETE");
    await page.clock.fastForward(121000);
    assert.equal((await timeout).status(), 200);
    await page.waitForEvent("load");
    await open.tap();
    assert.equal(await input.inputValue(), "");
    const url = base + "/checkout/1?type=purchase&item=product";
    await page.goto(url);
    const name = page.getByLabel("Full name", { exact: true });
    await name.fill("First Visitor");
    await page.getByLabel("Email address", { exact: true }).fill("first@example.invalid");
    await page.waitForFunction(() => Object.keys(sessionStorage).some((k) => k.startsWith("checkout:")));
    await page.route("**/api/checkout/session", (route) => route.abort(), { times: 1 });
    await page.clock.fastForward(121000);
    await page.locator(".session-lock").waitFor();
    assert.equal(await name.isVisible(), false);
    await page.clock.fastForward(4000);
    await page.waitForURL(base + "/");
    assert.equal(
      await page.evaluate(() => Object.keys(sessionStorage).some((k) => k.startsWith("checkout:"))),
      false,
    );
    await page.goto(url);
    assert.equal(await name.inputValue(), "");
    assert.equal(await page.getByLabel("Email address", { exact: true }).inputValue(), "");
    await name.fill("Another Visitor");
    const abandoned = page.waitForResponse((r) => r.request().method() === "DELETE");
    await page.goBack();
    assert.equal((await abandoned).status(), 200);
    await page.waitForURL(base + "/");
    assert.doesNotMatch(
      await page.locator("body").innerText(),
      /First Visitor|Another Visitor|first@example/,
    );
  } finally {
    await browser.close();
  }
}
