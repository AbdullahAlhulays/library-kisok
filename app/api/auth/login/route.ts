import { createSession, loginLimit } from "@/lib/auth";
import { database } from "@/lib/db";
import { fail, HttpError, jsonBody, sameOrigin } from "@/lib/http";
import { hashPassword, verifyPassword } from "@/lib/passwords";
export const runtime = "nodejs";
const dummy = hashPassword("unused-dummy-password");
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const body = await jsonBody(request);
    if (
      typeof body.username !== "string" ||
      !/^[a-z0-9_.-]{3,50}$/i.test(body.username) ||
      typeof body.password !== "string" ||
      body.password.length > 128
    )
      throw new HttpError(400, "Enter a valid username and password.");
    await loginLimit(body.username);
    const { rows } = await database("auth").query(
      "SELECT * FROM authenticate_staff($1)",
      [body.username.toLowerCase()],
    );
    const account = rows[0];
    const valid = await verifyPassword(
      body.password,
      account?.password_hash ?? (await dummy),
    );
    if (!account?.is_active || !valid)
      throw new HttpError(401, "Invalid username or password.");
    await createSession(account.id,account.password_hash);
    return Response.json({ role: account.role });
  } catch (error) {
    return fail(error);
  }
}
