import { readFile } from "node:fs/promises";
import type { Client, PoolClient } from "pg";

// Use one connection throughout; the schema itself is the migration marker.
export async function migrate(client: Client | PoolClient) {
  await client.query("BEGIN");
  try {
    await client.query("SELECT pg_advisory_xact_lock(846231001)");
    const applied = (await client.query("SELECT to_regclass('public.sales') AS sales")).rows[0].sales;
    let changed = false;
    if (!applied) {
      await client.query(await readFile("database/migrations/001-circulation.sql", "utf8"));
      await client.query(await readFile("database/circulation-seed.sql", "utf8"));
      changed = true;
    }
    const checkout = await client.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='sales' AND column_name='checkout_key'",
    );
    if (!checkout.rowCount) {
      await client.query(await readFile("database/migrations/002-checkout.sql", "utf8"));
      changed = true;
    }
    const returnDates = await client.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='public_catalog' AND column_name='next_return_date'",
    );
    if (!returnDates.rowCount) {
      await client.query(await readFile("database/migrations/003-public-return-dates.sql", "utf8"));
      changed = true;
    }
    if (!(await client.query("SELECT to_regclass('public.product_sales') AS retail")).rows[0].retail) {
      await client.query(await readFile("database/migrations/004-retail.sql", "utf8"));
      await client.query(await readFile("database/products-seed.sql", "utf8"));
      changed = true;
    }
    const localized = await client.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='name_ar'",
    );
    if (!localized.rowCount) {
      await client.query(await readFile("database/migrations/005-localization.sql", "utf8"));
      await client.query(await readFile("database/studio-seed.sql", "utf8"));
      changed = true;
    }
    await client.query(await readFile("database/refresh-descriptions.sql", "utf8"));
    const permissions = await readFile("database/permissions.sql", "utf8");
    await client.query(permissions.replace(/^\s*(?:BEGIN|COMMIT);\s*$/gm, ""));
    await client.query("COMMIT");
    return changed;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}
