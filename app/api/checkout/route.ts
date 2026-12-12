import { expireReservations } from "@/lib/db";
import { rateLimit } from "@/lib/auth";
import { completeCheckout } from "@/lib/checkout";
import { fail, jsonBody, sameOrigin } from "@/lib/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    await rateLimit("checkout",60,60);
    await expireReservations();
    const reference = await completeCheckout(await jsonBody(request));
    return Response.json({ reference, receipt_url: `/receipts/${reference}` }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return fail(error); }
}
