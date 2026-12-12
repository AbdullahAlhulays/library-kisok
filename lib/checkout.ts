import "server-only";
import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { database } from "./db";
import { HttpError } from "./http";
import type { Receipt } from "./checkout-types";
import { validateCheckout } from "./checkout-validation";

export const checkoutCookie = "checkout_session";
export const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export const receiptCookie = "folio_receipt";
export async function validSession(token: string) {
  if (!/^[0-9a-f]{64}$/.test(token)) return false;
  const result = await database("auth").query("SELECT checkout_session_valid($1) AS valid", [hash(token)]);
  return result.rows[0].valid;
}
export async function checkoutAccess() {
  const token = (await cookies()).get(checkoutCookie)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token))
    throw new HttpError(401, "Start checkout again to continue.");
  if (!(await validSession(token))) throw new HttpError(409, "Your session ended. Start a new checkout.");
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
      throw new HttpError(
        409,
        "The stock, copy, price, dates, or checkout details changed. Review your checkout and try again.",
      );
    throw error;
  }
}
export async function getReceipt(reference: string): Promise<Receipt | undefined> {
  if (reference === "current") reference = (await cookies()).get(receiptCookie)?.value ?? "";
  if (!/^(PUR|BRW|POS)-[0-9a-f-]{36}$/.test(reference)) return undefined;
  let access: string;
  try {
    access = await checkoutAccess();
  } catch (error) {
    if (!(error instanceof HttpError)) throw error;
    return undefined;
  }
  const result = await database("auth").query<{ receipt: Receipt }>(
    "SELECT receipt FROM (SELECT checkout_receipt($1,$2) AS receipt) r WHERE (receipt->>'created_at')::timestamptz > now() - interval '2 minutes'",
    [reference, access],
  );
  return result.rows[0]?.receipt;
}
