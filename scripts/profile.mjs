import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const urls = [process.argv[2] || "http://127.0.0.1:3000", process.argv[4]].filter(Boolean);
  for (let trial = 0; trial < 3; trial++) {
    for (const url of urls) {
      const page = await browser.newPage({
        deviceScaleFactor: Number(process.argv[3] || 1),
        viewport: { width: 1280, height: 800 },
      });
      const session = await page.context().newCDPSession(page);
      await session.send("Performance.enable");
      await page.addInitScript(() => {
        const observer = new MutationObserver(() => {
          if (!document.querySelector(".library-scene[data-cover-ids]")) return;
          performance.mark("covers-loaded");
          observer.disconnect();
        });
        observer.observe(document, {
          subtree: true,
          attributes: true,
          attributeFilter: ["data-cover-ids"],
        });
      });
      await page.goto(url);
      await page.waitForSelector(".library-scene[data-cover-ids]");
      const ready = await page.evaluate(() =>
        Math.round(performance.getEntriesByName("covers-loaded")[0].startTime),
      );
      await page.waitForTimeout(1200);
      const refreshHz = await page.evaluate(async () => {
        const start = await new Promise(requestAnimationFrame);
        let end = start;
        for (let i = 0; i < 20; i++) end = await new Promise(requestAnimationFrame);
        return 20000 / (end - start);
      });
      await page.mouse.move(640, 400);
      await page.mouse.down();
      const result = await page.evaluate(async () => {
        const host = document.querySelector(".library-scene"),
          gl = host.querySelector("canvas").getContext("webgl2");
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        const gpu = ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        const canvas = host.querySelector("canvas");
        const dragStart = performance.now();
        canvas.dispatchEvent(
          new PointerEvent("pointermove", {
            pointerId: 1,
            clientX: 440,
            clientY: 400,
            buttons: 1,
            bubbles: true,
          }),
        );
        const heading = () => Number(document.querySelector(".camera-heading").dataset.heading);
        while (heading() < 46 && performance.now() - dragStart < 1000)
          await new Promise(requestAnimationFrame);
        const drag90 = performance.now() - dragStart;
        if (heading() < 46) throw Error("Drag was ignored");
        canvas.dispatchEvent(
          new PointerEvent("pointerup", { pointerId: 1, clientX: 440, clientY: 400, bubbles: true }),
        );
        await new Promise((resolve) => setTimeout(resolve, 850));
        const turn = document.querySelector('[aria-label="Look right"]');
        let last = 0,
          changed = host.dataset.renderCount,
          draws = 0;
        const times = [],
          start = performance.now();
        turn.click();
        const timer = setInterval(() => turn.click(), 200);
        await new Promise((resolve) => {
          function sample() {
            const now = performance.now();
            if (changed !== host.dataset.renderCount) {
              changed = host.dataset.renderCount;
              times.push(now - (last || start));
              last = now;
              draws += Number(host.dataset.drawCalls);
            }
            if (now - start < 5000) requestAnimationFrame(sample);
            else resolve();
          }
          requestAnimationFrame(sample);
        });
        clearInterval(timer);
        const first = times[0];
        times.sort((a, b) => a - b);
        return {
          gpu,
          first,
          drag90,
          fps: (1000 * times.length) / (last - start),
          mean: (last - start) / times.length,
          p95: times[Math.floor(times.length * 0.95)],
          draws: draws / times.length,
        };
      });
      await page.waitForTimeout(1400);
      await session.send("HeapProfiler.collectGarbage");
      const { metrics } = await session.send("Performance.getMetrics");
      console.log(
        JSON.stringify({
          ...result,
          url,
          refreshHz,
          ready,
          heapMiB: metrics.find((m) => m.name === "JSHeapUsedSize").value / 1048576,
        }),
      );
      await page.close();
    }
  }
} finally {
  await browser.close();
}
