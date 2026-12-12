import { loadEnvConfig } from "@next/env";
import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { migrate } from "./migrations";

async function main() {
  loadEnvConfig(process.cwd());
  const connectionString = process.env.SETUP_DATABASE_URL;
  const options = connectionString ? { connectionString } : {
    host: "127.0.0.1", port: Number(process.env.KIOSK_LOCAL_PORT || 55433), database: "library_kiosk", user: "local_owner",
    password: JSON.parse(await readFile(".cache/local-database.json", "utf8")).ownerPassword,
  };
  const client = new Client({ ...options, connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    const changed = await migrate(client);
    if (process.argv.includes("--seed-catalog")) {
      await client.query(await readFile("database/catalog-seed.sql", "utf8"));
      console.log("Added demonstration catalog books and copies; existing records preserved.");
    }
    const { rows } = await client.query("SELECT count(*)::int AS tables FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'");
    console.log(`${changed ? "Applied database migrations" : "Migrations already applied"}; ${rows[0].tables} application tables. Existing records preserved.`);
  } finally { await client.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
