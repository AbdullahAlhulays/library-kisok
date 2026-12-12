import { loadEnvConfig } from "@next/env";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { hashPassword } from "../lib/passwords";
loadEnvConfig(process.cwd());
async function main() {
  const { SETUP_DATABASE_URL, INITIAL_USERNAME, INITIAL_PASSWORD, INITIAL_EMPLOYEE_ID } = process.env;
  if (!INITIAL_USERNAME || !INITIAL_PASSWORD || !INITIAL_EMPLOYEE_ID)
    throw new Error("Set INITIAL_USERNAME, INITIAL_PASSWORD, and INITIAL_EMPLOYEE_ID in your environment.");
  if (!/^[a-z0-9_.-]{3,50}$/.test(INITIAL_USERNAME) || !/^\d+$/.test(INITIAL_EMPLOYEE_ID))
    throw new Error("Invalid username or employee ID.");
  const pool = new Pool(
    SETUP_DATABASE_URL
      ? { connectionString: SETUP_DATABASE_URL }
      : {
          host: "127.0.0.1",
          port: Number(process.env.KIOSK_LOCAL_PORT || 55433),
          database: "library_kiosk",
          user: "local_owner",
          password: JSON.parse(await readFile(".cache/local-database.json", "utf8")).ownerPassword,
        },
  );
  try {
    await pool.query("INSERT INTO user_accounts(employee_id,username,password_hash) VALUES($1,$2,$3)", [
      Number(INITIAL_EMPLOYEE_ID),
      INITIAL_USERNAME,
      await hashPassword(INITIAL_PASSWORD),
    ]);
    console.log("Staff account created.");
  } finally {
    await pool.end();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
