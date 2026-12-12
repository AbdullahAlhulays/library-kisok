import { cookies } from "next/headers";
import { chromium } from "playwright";
import { checkoutCookie, getReceipt } from "@/lib/checkout";
import { fail, HttpError } from "@/lib/http";
export const runtime = "nodejs";
const state = globalThis as unknown as { receiptPdfJobs?: number };
export async function GET(_request: Request, { params }: { params: Promise<{ reference: string }> }) {
  if (process.env.KIOSK_SHARED_DEVICE === "1") return new Response(null,{status:404});
  let acquired = false;
  try {
    const { reference } = await params;
    const receipt=await getReceipt(reference);
    if (!receipt) throw new HttpError(404, "Receipt not found.");
    if ((state.receiptPdfJobs ?? 0) >= 2) throw new HttpError(429, "PDF service is busy. Please try again shortly.");
    state.receiptPdfJobs = (state.receiptPdfJobs ?? 0) + 1; acquired = true;
    // Always use a configured internal origin; never forward cookies to a caller-supplied host.
    const origin = new URL(process.env.KIOSK_INTERNAL_ORIGIN || `http://127.0.0.1:${process.env.PORT || "3000"}`).origin;
    const token = (await cookies()).get(checkoutCookie)!.value;
    const browser = await chromium.launch({ channel: "chrome", headless: true });
    try {
      const context = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: "block" });
      await context.addCookies([{name:"folio_lang",value:(await cookies()).get("folio_lang")?.value==="ar"?"ar":"en",url:origin},{ name: checkoutCookie, value: token, url: origin, httpOnly: true, sameSite: "Strict" }]);
      const page = await context.newPage();
      await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const response = await page.goto(`${origin}/receipts/${receipt.reference}`, { waitUntil: "networkidle", timeout: 20000 });
      if (!response?.ok()) throw new HttpError(503, "Receipt PDF could not be generated. Please try again.");
      await page.locator(".receipt-document").waitFor();
      const pdf = await page.pdf({ format: "A4", printBackground: true, margin: { top: "12mm", bottom: "12mm", left: "15mm", right: "15mm" } });
      return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="Folio-Dune-receipt.pdf"`, "Cache-Control": "private, no-store" } });
    } finally { await browser.close(); }
  } catch (error) { return fail(error); }
  finally { if (acquired) state.receiptPdfJobs!--; }
}
