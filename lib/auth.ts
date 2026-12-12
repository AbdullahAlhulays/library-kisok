import "server-only";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { database } from "./db";
import { HttpError } from "./http";
type StaffRole = "admin" | "librarian";
export const cookieOptions = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export async function rateLimit(bucket: string, maximum: number, seconds: number) {
  const { rows } = await database("auth").query("SELECT take_request($1,$2,$3) AS allowed", [bucket, maximum, seconds]);
  if (!rows[0].allowed) throw new HttpError(429, "Too many requests. Please try again later.");
}
export async function loginLimit(username: string) {
  await rateLimit("login", 60, 60);
  await rateLimit("login:" + digest(username.toLowerCase()), 8, 900);
}
export async function createSession(accountId: number, verifiedHash: string) {
  const jar = await cookies();
  const old = jar.get("staff_session")?.value;
  if (old) await database("auth").query("SELECT sign_out($1)", [digest(old)]);
  const token = randomBytes(32).toString("hex");
  const { rows } = await database("auth").query("SELECT set_staff_session($1,$2,$3) AS ok", [accountId, digest(token), verifiedHash]);
  if (!rows[0].ok) throw new HttpError(401,"Sign in again.");
  jar.set("staff_session", token, { ...cookieOptions, maxAge: 8 * 3600 });
}
export async function currentStaff() {
  const token = (await cookies()).get("staff_session")?.value;
  if (!token) return null;
  const { rows } = await database("auth").query<{id:number;role:StaffRole}>("SELECT * FROM session_identity($1)", [digest(token)]);
  return rows[0] ?? null;
}
export async function requireStaff(adminOnly = false) {
  const staff = await currentStaff();
  if (!staff) throw new HttpError(401, "Staff login required.");
  if (adminOnly && staff.role !== "admin")
    throw new HttpError(403, "Administrator access required.");
  return staff;
}
export async function logout() {
  const jar = await cookies();
  const token = jar.get("staff_session")?.value;
  if (token) await database("auth").query("SELECT sign_out($1)", [digest(token)]);
  jar.set("staff_session", "", { ...cookieOptions, maxAge: 0 });
}
