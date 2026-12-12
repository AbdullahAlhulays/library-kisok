import "server-only";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { database } from "./db";
import { HttpError } from "./http";
type StaffRole = "admin" | "librarian";
type Session = { accountId: number; expires: number };
const state = globalThis as unknown as {
  staffSessions?: Map<string, Session>;
  loginLimits?: Map<string, { count: number; expires: number }>;
};
const sessions = (state.staffSessions ??= new Map());
const limits = (state.loginLimits ??= new Map());
export const cookieOptions = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
function prune() {
  for (const [key, session] of sessions)
    if (session.expires < Date.now()) sessions.delete(key);
}
export function loginLimit(username: string) {
  for (const [key, item] of limits)
    if (item.expires < Date.now()) limits.delete(key);
  const key = username.toLowerCase();
  const item = limits.get(key) ?? {
    count: 0,
    expires: Date.now() + 15 * 60000,
  };
  if (++item.count > 8 || limits.size > 10000)
    throw new HttpError(
      429,
      "Too many login attempts. Try again in 15 minutes.",
    );
  limits.set(key, item);
}
export async function createSession(accountId: number) {
  prune();
  if (sessions.size >= 1000)
    throw new HttpError(503, "Session capacity reached. Try again later.");
  const jar = await cookies();
  const old = jar.get("staff_session")?.value;
  if (old) sessions.delete(digest(old));
  const token = randomBytes(32).toString("hex");
  sessions.set(digest(token), { accountId, expires: Date.now() + 8 * 3600000 });
  jar.set("staff_session", token, { ...cookieOptions, maxAge: 8 * 3600 });
}
export async function currentStaff() {
  prune();
  const token = (await cookies()).get("staff_session")?.value;
  const session = token && sessions.get(digest(token));
  if (!session) return null;
  // Revalidate active status and role on every protected request.
  const { rows } = await database("auth").query<{
    id: number;
    role: StaffRole;
  }>("SELECT * FROM staff_identity($1)", [session.accountId]);
  if (!rows[0]) {
    sessions.delete(digest(token));
    return null;
  }
  return rows[0];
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
  if (token) sessions.delete(digest(token));
  jar.set("staff_session", "", { ...cookieOptions, maxAge: 0 });
}
