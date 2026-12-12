import "server-only";
import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { database } from "./db";
import { HttpError } from "./http";
import type { Receipt } from "./checkout-types";
import { validateCheckout } from "./checkout-validation";

export const checkoutCookie = "checkout_session";
export const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export async function checkoutAccess() {
  const token = (await cookies()).get(checkoutCookie)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) throw new HttpError(401, "Start checkout again to continue.");
  return hash(token);
}
export async function completeCheckout(body: Record<string, unknown>) {
  const access = await checkoutAccess();
  const { request_id, data } = validateCheckout(body);
  try {
    const result = await database("auth").query<{ reference: string }>(
      "SELECT complete_checkout($1::jsonb,$2::uuid,$3,$4) AS reference",
      [JSON.stringify(data), request_id, access, hash(JSON.stringify(data))],
    );
    return result.rows[0].reference;
  } catch (error) {
    if ((error as { code?: string }).code === "23514")
      throw new HttpError(409, "The stock, copy, price, dates, or checkout details changed. Review your checkout and try again.");
    throw error;
  }
}
export async function getReceipt(reference: string): Promise<Receipt | undefined> {
  if (!/^(PUR|BRW|POS)-[0-9a-f-]{36}$/.test(reference)) return undefined;
  let access: string;
  try { access = await checkoutAccess(); } catch { return undefined; }
  const result = await database("auth").query<{ receipt: Receipt }>("SELECT checkout_receipt($1,$2) AS receipt", [reference, access]);
  return result.rows[0]?.receipt;
}
