import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { cookieOptions } from "@/lib/auth";
import { checkoutCookie } from "@/lib/checkout";
import { fail, sameOrigin } from "@/lib/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const jar = await cookies();
    const old = jar.get(checkoutCookie)?.value;
    jar.set(checkoutCookie, old && /^[0-9a-f]{64}$/.test(old) ? old : randomBytes(32).toString("hex"), {
      ...cookieOptions,
      maxAge: 3600,
    });
    return Response.json({ ready: true, new_session: !old }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return fail(error);
  }
}
export async function DELETE(request: Request) {
  try {
    sameOrigin(request);
    (await cookies()).delete("kiosk_session");
    (await cookies()).set(checkoutCookie, "", { ...cookieOptions, maxAge: 0 });
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return fail(error);
  }
}
