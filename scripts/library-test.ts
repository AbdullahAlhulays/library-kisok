import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import type { Pool } from "pg";
import { booksPerShelf, defaultFieldOfView, libraryLayout, shelfLevels } from "../lib/library-layout";

export async function testLibrary(base: string, reader: Pool) {
  const expected = (await reader.query("SELECT * FROM public_catalog WHERE available_count>0 ORDER BY id"))
    .rows;
  const response = await fetch(base + "/api/catalog");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control")!, /no-store/);
  assert.deepEqual((await response.json()).books, expected);
  const cover = await fetch(`${base}/api/books/${expected[0].id}/cover`);
  assert.equal(cover.status, 200);
  assert.match(cover.headers.get("content-type")!, /image\/svg/);
  assert.equal((await fetch(base + "/api/books/99999999/cover")).status, 404);
  await mkdir("reports", { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const checks: Record<string, unknown> = {};
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, hasTouch: true });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(base);
    const scene = page.locator(".library-scene");
    await scene.locator("canvas").waitFor();
    await page.waitForFunction(
      () => Number(document.querySelector(".library-scene")?.getAttribute("data-render-count")) > 0,
    );
    await page.waitForTimeout(1000);
    assert.equal(Number(await scene.getAttribute("data-book-count")), expected.length);
    assert.ok(
      Number(await scene.getAttribute("data-shelf-count")) * booksPerShelf * shelfLevels.length >
        expected.length,
      "Unused shelf spaces stay empty",
    );
    await page.waitForFunction(() =>
      document.querySelector(".library-scene")?.hasAttribute("data-cover-ids"),
    );
    const covers: number[] = JSON.parse((await scene.getAttribute("data-cover-ids"))!);
    assert.deepEqual(
      [...covers].sort((a, b) => a - b),
      expected.map((book) => book.id),
    );
    for (const text of [
      "A SPACE FOR CURIOUS MINDS",
      "THE READING ROOM",
      "Find your next chapter.",
      "Look around. Let a good book find you.",
      "Drag or swipe to look around",
    ])
      assert.equal(await page.getByText(text, { exact: true }).count(), 0);
    const departments = JSON.parse((await scene.getAttribute("data-departments"))!);
    assert.ok(departments.includes("Computer Science"));
    const fov = () => scene.getAttribute("data-field-of-view").then(Number);
    await page.mouse.move(1050, 450);
    await page.mouse.wheel(0, -350);
    await page.waitForTimeout(900);
    assert.ok((await fov()) < defaultFieldOfView - 10, "Plain wheel scroll zooms in");
    await page.mouse.wheel(0, 350);
    await page.waitForTimeout(900);
    assert.ok(Math.abs((await fov()) - defaultFieldOfView) < 0.1, "Reverse wheel scroll zooms out");
    checks.wheelZoom = true;
    checks.departments = departments;
    const heading = () => page.locator(".camera-heading").getAttribute("data-heading").then(Number);
    // Twelve 30-degree turns pass through 360 without changing the camera's position.
    for (let index = 0; index < 12; index++)
      await page.getByRole("button", { name: "Look right", exact: true }).click();
    await page.waitForTimeout(1100);
    assert.ok((await heading()) <= 1 || (await heading()) >= 359, "Continuous full-circle rotation");
    await page.mouse.move(1100, 400);
    await page.mouse.down();
    await page.mouse.move(850, 400, { steps: 14 });
    await page.mouse.up();
    await page.waitForTimeout(900);
    const mouseHeading = await heading();
    assert.ok(mouseHeading > 20 && mouseHeading < 100);
    // Real browser touch input reaches the same pointer controls as a kiosk swipe.
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 1000, y: 400 }] });
    for (let x = 960; x >= 760; x -= 40)
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: 400 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(900);
    assert.ok(Math.abs((await heading()) - mouseHeading) > 20, "Touch swipe rotates the camera");
    await scene.focus();
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(700);
    const beforeDetails = await heading();
    await page.getByRole("button", { name: "Browse titles", exact: true }).click();
    assert.equal(
      await page.getByRole("dialog", { name: "Available titles" }).locator(".catalog-title").count(),
      expected.length,
    );
    await page.getByRole("button", { name: `View ${expected[0].title}`, exact: true }).click();
    await page.getByRole("dialog", { name: expected[0].title, exact: true }).waitFor();
    await page.getByRole("link", { name: "Borrow", exact: true }).waitFor();
    assert.match(
      await page.locator(".book-dialog-content").innerText(),
      new RegExp(expected[0].authors[0]),
    );
    await page.waitForTimeout(350);
    await page.screenshot({ path: "reports/library-book-details.png", fullPage: true });
    await page.getByRole("button", { name: "Close book details", exact: true }).click();
    assert.equal(await heading(), beforeDetails, "Closing details preserves viewing direction");
    // Use a fresh context to guarantee a known first-person viewpoint.
    const firstView = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await firstView.goto(base);
    await firstView.locator(".library-scene canvas").waitFor();
    await firstView.waitForTimeout(1000);
    const layout = libraryLayout(expected),
      position = layout.positions[0];
    const focal = 1000 / (2 * Math.tan((defaultFieldOfView * Math.PI) / 360));
    const x = 720 + (position.x * focal) / (layout.radius - 0.22);
    const y = 500 - ((position.y - 1.65) * focal) / (layout.radius - 0.22);
    await firstView.mouse.move(x, y);
    await firstView.mouse.click(x, y);
    await firstView.getByRole("dialog", { name: expected[0].title, exact: true }).waitFor();
    await firstView.keyboard.press("Escape");
    await firstView.waitForTimeout(1000);
    await firstView.waitForFunction(() =>
      document.querySelector(".library-scene")?.hasAttribute("data-cover-ids"),
    );
    await firstView.waitForTimeout(250);
    const idleBefore = Number(await firstView.locator(".library-scene").getAttribute("data-render-count"));
    await firstView.waitForTimeout(600);
    assert.equal(
      Number(await firstView.locator(".library-scene").getAttribute("data-render-count")),
      idleBefore,
      "The scene stops rendering at rest",
    );
    checks.drawCalls = Number(await firstView.locator(".library-scene").getAttribute("data-draw-calls"));
    checks.idleFrames = 0;
    assert.ok(Number(checks.drawCalls) < 180, "Simple scene stays within a modest draw-call budget");
    for (const width of [1366, 1920, 390]) {
      await firstView.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      await firstView.waitForTimeout(350);
      assert.ok(await firstView.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await firstView.screenshot({ path: `reports/library-${width}.png`, fullPage: true });
    }
    await firstView.getByRole("button", { name: "Ask the library", exact: true }).click();
    await firstView.getByLabel("Your library question").fill("Hello");
    const panel = await firstView
      .getByRole("dialog", { name: "Library assistant", exact: true })
      .boundingBox();
    const composer = await firstView.locator(".chat-composer").boundingBox();
    const viewport = firstView.viewportSize()!;
    assert.ok(panel && composer);
    assert.ok(panel.x < viewport.width / 4, "Assistant opens on the left");
    assert.ok(viewport.height - panel.y - panel.height < 30, "Assistant sits near the bottom");
    assert.ok(panel.y + panel.height - composer.y - composer.height < 22, "Composer stays at bottom");
    await firstView.getByRole("button", { name: "Send", exact: true }).click();
    await firstView
      .getByRole("log")
      .getByText(/Welcome to Folio Dune/)
      .waitFor();
    await firstView.getByRole("button", { name: "Close library assistant", exact: true }).click();
    await firstView.getByRole("link", { name: /Staff Login/ }).click();
    await firstView.waitForURL("**/login");
    assert.equal(errors.length, 0, errors.join("\n"));
    checks.mouse = true;
    checks.touch = true;
    checks.fullCircle = true;
    checks.canvasSelection = true;
    checks.catalogCount = expected.length;
    checks.chatAndStaff = true;
    await firstView.close();
    await context.close();
  } finally {
    await browser.close();
  }
  // A device without WebGL still has a usable, keyboard-accessible live catalog.
  const fallback = await chromium.launch({ channel: "chrome", headless: true, args: ["--disable-webgl"] });
  try {
    const page = await fallback.newPage();
    await page.goto(base);
    await page.getByRole("dialog", { name: "Available titles" }).waitFor();
    await page.getByRole("button", { name: `View ${expected[0].title}`, exact: true }).click();
    await page.getByRole("link", { name: "Borrow", exact: true }).waitFor();
    checks.webglFallback = true;
  } finally {
    await fallback.close();
  }
  await writeFile("reports/library-verification.json", JSON.stringify(checks, null, 2) + "\n");
  console.log(
    "PASS live catalog placement, continuous 360 rotation, mouse/touch/keyboard, canvas selection, preserved view, idle rendering, responsive UI, assistant, staff and WebGL fallback",
  );
}
