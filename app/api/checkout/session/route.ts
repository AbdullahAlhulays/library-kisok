import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { cookieOptions, rateLimit } from "@/lib/auth";
import { checkoutCookie, hash, receiptCookie, validSession } from "@/lib/checkout";
import { forgetConversation } from "@/lib/conversation";
import { database } from "@/lib/db";
import { fail, sameOrigin } from "@/lib/http";

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const jar = await cookies();
    const old = jar.get(checkoutCookie)?.value;
    const reuse = old && (await validSession(old));
    if (!reuse) {
      await rateLimit("start-checkout", 120, 60);
      const token = randomBytes(32).toString("hex");
      await rateLimit("checkout-session:" + hash(token), 1, 900);
      jar.set(checkoutCookie, token, { ...cookieOptions, maxAge: 900 });
    }
    return Response.json(
      { ready: true, new_session: !reuse },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  try {
    sameOrigin(request);
    const jar = await cookies();
    const token = jar.get(checkoutCookie)?.value;
    await forgetConversation();
    if (token) await database("auth").query("SELECT close_checkout_session($1)", [hash(token)]);
    for (const name of [checkoutCookie, receiptCookie]) jar.set(name, "", { ...cookieOptions, maxAge: 0 });
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return fail(error);
  }
}
