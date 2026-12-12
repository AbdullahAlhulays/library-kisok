import "server-only";
import { Pool } from "pg";

type DatabaseAccess = "public" | "librarian" | "admin" | "auth";
const names = {
  public: "KIOSK_DATABASE_URL",
  librarian: "LIBRARIAN_DATABASE_URL",
  admin: "ADMIN_DATABASE_URL",
  auth: "AUTH_DATABASE_URL",
} as const;
const globalPools = globalThis as unknown as {
  kioskPools?: Partial<Record<DatabaseAccess, Pool>>;
};
const pools = (globalPools.kioskPools ??= {});
export function database(access: DatabaseAccess) {
  if (!pools[access]) {
    const connectionString = process.env[names[access]];
    if (!connectionString) throw new Error(`Missing ${names[access]}`);
    pools[access] = new Pool({
      connectionString,
      options: "-c timezone=Asia/Riyadh",
      max: 5,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
      statement_timeout: 10000,
    });
    pools[access]!.on("error", (error) =>
      console.error("Database pool error", error.message),
    );
  }
  return pools[access]!;
}

let nextSweep = 0;
export async function expireReservations() {
  if (Date.now() < nextSweep) return;
  await database("auth").query("SELECT expire_reservations()");
  nextSweep = Date.now() + 30000;
}
