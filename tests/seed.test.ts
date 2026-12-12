import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";

test("seed preserves unrelated partial data and safely reruns on fresh fixtures", async () => {
  const directory = path.resolve(".cache", `seed-test-${Date.now()}`);
  const password = randomBytes(24).toString("hex");
  const cluster = new EmbeddedPostgres({
    databaseDir: directory,
    user: "seed_owner",
    password,
    port: 55434,
    persistent: true,
    authMethod: "scram-sha-256",
    postgresFlags: ["-h", "127.0.0.1"],
    onLog: () => {},
    onError: () => {},
  });
  let pool: Pool | undefined;
  let started = false;
  try {
    await cluster.initialise();
    await cluster.start();
    started = true;
    await cluster.createDatabase("seed_test");
    pool = new Pool({
      host: "127.0.0.1",
      port: 55434,
      user: "seed_owner",
      password,
      database: "seed_test",
    });
    await pool.query(await readFile("database/schema.sql", "utf8"));
    // Explicit identity avoids advancing the fixture sequences for this partial-data test.
    await pool.query(
      "INSERT INTO authors(id,first_name,last_name) OVERRIDING SYSTEM VALUE VALUES(1000000,'Existing','Person')",
    );
    const seed = await readFile("database/seed.sql", "utf8");
    await assert.rejects(pool.query(seed), { code: "P0001" });
    await pool.query("ROLLBACK");
    assert.equal(
      (await pool.query("SELECT first_name FROM authors WHERE id=1000000"))
        .rows[0].first_name,
      "Existing",
    );
    assert.equal(
      (await pool.query("SELECT count(*)::int AS n FROM books")).rows[0].n,
      0,
    );
    await pool.query("DELETE FROM authors WHERE id=1000000");
    await pool.query(seed);
    const snapshot = async () =>
      (
        await pool!.query(`SELECT jsonb_build_object(
      'books',(SELECT count(*) FROM books),'authors',(SELECT count(*) FROM authors),
      'copies',(SELECT count(*) FROM book_copies),'relationships',(SELECT count(*) FROM book_authors),
      'invoices',(SELECT count(*) FROM invoices),'items',(SELECT count(*) FROM invoice_items)) AS counts`)
      ).rows[0].counts;
    const before = await snapshot();
    assert.deepEqual(before, {
      books: 10,
      authors: 6,
      copies: 14,
      relationships: 12,
      invoices: 3,
      items: 7,
    });
    await pool.query(seed);
    await pool.query(seed);
    assert.deepEqual(await snapshot(), before);
  } finally {
    await pool?.end();
    if (started) {
      if (process.platform === "win32") {
        const binary = "@embedded-postgres/windows-x64";
        const { pg_ctl } = await import(binary);
        await promisify(execFile)(
          pg_ctl,
          ["stop", "-D", directory, "-m", "fast", "-w"],
          { windowsHide: true },
        );
      } else await cluster.stop();
    }
  }
});
