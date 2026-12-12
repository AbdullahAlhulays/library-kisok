import { testKiosk } from "./kiosk-test";
import { testRetail } from "./retail-test";
// Isolated real PostgreSQL + Next.js test. Never uses your configured database.
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import path from "node:path";
import { spawn, execFile, type ChildProcess } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
import { testLibrary } from "./library-test";
import { testCheckout } from "./checkout-test";
import { migrate } from "./migrations";
import { testCirculation } from "./circulation-test";
import { hashPassword } from "../lib/passwords";

const base = "http://localhost:3100";
const results: string[] = [];
function check(name: string, action: () => unknown) {
  action();
  results.push(name);
  console.log(`PASS ${name}`);
}
async function main() {
  await mkdir(".cache", { recursive: true });
  const ownerPassword = randomBytes(24).toString("hex");
  const databaseDir = path.resolve(".cache", `postgres-test-${Date.now()}`);
  const cluster = new EmbeddedPostgres({
    databaseDir,
    user: "test_owner",
    password: ownerPassword,
    port: 55432,
    persistent: true,
    authMethod: "scram-sha-256",
    postgresFlags: ["-h", "127.0.0.1"],
    initdbFlags: ["--encoding=UTF8"],
    onLog: () => {},
    onError: (message) => console.error(String(message)),
  });
  let server: ChildProcess | undefined;
  const pools: Pool[] = [];
  try {
    await cluster.initialise();
    await cluster.start();
    await cluster.createDatabase("kiosk_test");
    const owner = new Pool({
      connectionString: `postgresql://test_owner:${ownerPassword}@127.0.0.1:55432/kiosk_test`,
    });
    pools.push(owner);
    for (const file of ["schema.sql", "seed.sql"])
      await owner.query(await readFile(path.join("database", file), "utf8"));
    const originalTables = (
      await owner.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")
    ).rows;
    const originalRecords: Record<string, unknown[]> = {};
    for (const { tablename } of originalTables)
      originalRecords[tablename] = (
        await owner.query(`SELECT to_jsonb(t) AS record FROM ${tablename} t ORDER BY to_jsonb(t)::text`)
      ).rows;
    const beforeMigration = (await owner.query("SELECT * FROM book_copies ORDER BY id")).rows;
    const migrationConnection = await owner.connect();
    try {
      assert.equal(await migrate(migrationConnection), true);
      assert.equal(await migrate(migrationConnection), false);
    } finally {
      migrationConnection.release();
    }
    assert.deepEqual(
      (await owner.query("SELECT * FROM book_copies WHERE id <= 14 ORDER BY id")).rows,
      beforeMigration,
    );
    for (const { tablename } of originalTables) {
      const expression =
        tablename === "books" ? "to_jsonb(t)-'price'-'is_borrowable'-'is_sellable'" : "to_jsonb(t)";
      const existing = (
        await owner.query(`SELECT ${expression} AS record FROM ${tablename} t ORDER BY ${expression}::text`)
      ).rows;
      for (const row of originalRecords[tablename])
        assert.ok(
          existing.some((value) => JSON.stringify(value) === JSON.stringify(row)),
          `Preserved ${tablename}`,
        );
    }
    check("migration preserves existing copies and safely reruns; exactly 17 application tables", () => {});
    assert.equal(
      (
        await owner.query(
          "SELECT count(*)::integer AS n FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'",
        )
      ).rows[0].n,
      17,
    );
    const env = {
      ...process.env,
      KIOSK_SHARED_DEVICE:"0",
      KIOSK_TEST_DIST: ".cache/next-test",
      DeepSeek_API: "",
      KIOSK_INTERNAL_ORIGIN: base,
    } as NodeJS.ProcessEnv;
    const roleEnvs = {
      kiosk_reader: "KIOSK_DATABASE_URL",
      kiosk_librarian: "LIBRARIAN_DATABASE_URL",
      kiosk_admin: "ADMIN_DATABASE_URL",
      kiosk_auth: "AUTH_DATABASE_URL",
    };
    await owner.query(
      `CREATE FUNCTION pg_temp.set_test_password(role_name text,secret text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE format('ALTER ROLE %I PASSWORD %L',role_name,secret); END $$`,
    );
    const rolePools: Record<string, Pool> = {};
    for (const [role, key] of Object.entries(roleEnvs)) {
      const password = randomBytes(24).toString("hex");
      await owner.query("SELECT pg_temp.set_test_password($1,$2)", [role, password]);
      const url = `postgresql://${role}:${password}@127.0.0.1:55432/kiosk_test`;
      env[key] = url;
      rolePools[role] = new Pool({ connectionString: url });
      pools.push(rolePools[role]);
    }
    await testCirculation(owner, rolePools.kiosk_librarian, rolePools.kiosk_reader, rolePools.kiosk_auth);
    check("circulation database rules, privacy and concurrent transactions", () => {});
    const reader = rolePools.kiosk_reader,
      librarian = rolePools.kiosk_librarian;
    for (const table of [
      "clients",
      "borrowings",
      "sales",
      "product_sales",
      "products",
      "books",
      "employees",
      "roles",
      "user_accounts",
      "invoices",
      "invoice_items",
      "publishers",
    ])
      await assert.rejects(reader.query(`SELECT * FROM ${table}`), {
        code: "42501",
      });
    check("public DB role denied base and private tables", () => {});
    for (const table of ["employees", "user_accounts", "invoices", "invoice_items"])
      await assert.rejects(librarian.query(`SELECT * FROM ${table}`), {
        code: "42501",
      });
    check("librarian DB role denied private tables", () => {});
    await assert.rejects(
      reader.query("INSERT INTO shelves(row_number,column_number) VALUES($1,$2)", [9, 9]),
      { code: "42501" },
    );
    await assert.rejects(
      owner.query(
        "INSERT INTO invoice_items(invoice_id,book_id,quantity,unit_price) VALUES($1,$2,$3,$4)",
        [1, 10, 0, 20],
      ),
      { code: "23514" },
    );
    await assert.rejects(
      owner.query("INSERT INTO book_copies(book_id,shelf_id,copy_code,status) VALUES($1,$2,$3,$4)", [
        999,
        1,
        "INVALID",
        "available",
      ]),
      { code: "23503" },
    );
    await assert.rejects(owner.query("DELETE FROM books WHERE id=$1", [1]), (error) =>
      ["23503", "23001"].includes((error as { code: string }).code),
    );
    await assert.rejects(
      owner.query("INSERT INTO shelves(row_number,column_number) VALUES($1,$2)", [1, 1]),
      { code: "23505" },
    );
    check(
      "constraints prevent invalid quantities, missing books, duplicates, and history deletion",
      () => {},
    );
    const publicRecord = (await reader.query("SELECT * FROM public_catalog WHERE id=$1", [1])).rows[0];
    check("seed has multiple copies and correct availability", () =>
      assert.equal(publicRecord.available_count, 2),
    );
    check("many-to-many author relationship", () =>
      assert.equal((publicRecord.authors as string[]).length, 1),
    );
    assert.equal(
      (await reader.query("SELECT authors FROM public_catalog WHERE id=$1", [3])).rows[0].authors.length,
      2,
    );
    const adminPassword = randomBytes(20).toString("hex"),
      staffPassword = randomBytes(20).toString("hex");
    for (const [employee, username, password] of [
      [1, "test_admin", adminPassword],
      [2, "test_librarian", staffPassword],
    ] as const)
      await owner.query("INSERT INTO user_accounts(employee_id,username,password_hash) VALUES($1,$2,$3)", [
        employee,
        username,
        await hashPassword(password),
      ]);
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", "3100"], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    const log = createWriteStream(".cache/integration-server.log");
    server.stdout?.pipe(log);
    server.stderr?.pipe(log);
    server.on("error", (error) => console.error(error));
    let ready = false;
    for (let i = 0; i < 90; i++) {
      if (server.exitCode !== null) break;
      try {
        if ((await fetch(base)).ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    assert.ok(ready, "Next.js did not start; inspect .cache/integration-server.log");
    const html = await (await fetch(base)).text();
    check("homepage renders kiosk and Staff Login", () => {
      assert.match(html, /Folio Dune/);
      assert.doesNotMatch(html, /Find your next chapter/);
      assert.match(html, /Staff Login/);
    });
    async function api(
      url: string,
      body?: Record<string, unknown>,
      cookie = "",
      method = body ? "POST" : "GET",
    ) {
      const response = await fetch(base + url, {
        method,
        headers: {
          Origin: base,
          "Content-Type": "application/json",
          Cookie: cookie,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return {
        response,
        data: await response.json(),
        cookie: response.headers
          .getSetCookie()
          .map((value) => value.split(";")[0])
          .join("; "),
      };
    }
    for (const query of ["Pythn Programming", "databse systems", "Maya Bennett", "9781000000001"]) {
      const found = await api(`/api/books?q=${encodeURIComponent(query)}`);
      assert.equal(found.response.status, 200);
      assert.ok(found.data.books.length, query);
      assert.ok(!JSON.stringify(found.data).includes("salary"));
      assert.ok(!JSON.stringify(found.data).includes("address"));
    }
    check("title typo, author, ISBN, and subject searches", () => {});
    assert.equal((await api("/api/books/9999")).response.status, 404);
    assert.equal((await api("/api/books/nope")).response.status, 400);
    for (const resource of [
      "clients",
      "borrowings",
      "sales",
      "products",
      "product_sales",
      "books",
      "employees",
      "roles",
      "user_accounts",
      "invoices",
      "invoice_items",
    ])
      assert.equal((await api(`/api/admin/${resource}`)).response.status, 401);
    check("direct public API requests denied all staff resources", () => {});
    assert.equal(
      (
        await api("/api/auth/login", {
          username: "test_admin",
          password: "wrong",
        })
      ).response.status,
      401,
    );
    const staffLogin = await api("/api/auth/login", {
      username: "test_librarian",
      password: staffPassword,
    });
    assert.equal(staffLogin.response.status, 200);
    const staffCookie = staffLogin.cookie;
    check("valid staff login returns HttpOnly SameSite cookie", () => {
      const header = staffLogin.response.headers.get("set-cookie")!;
      assert.match(header, /HttpOnly/i);
      assert.match(header, /SameSite=strict/i);
    });
    for (const resource of ["employees", "roles", "user_accounts", "invoices", "invoice_items"])
      assert.equal((await api(`/api/admin/${resource}`, undefined, staffCookie)).response.status, 403);
    check("librarian API denied admin resources", () => {});
    const added = await api("/api/admin/books", { title: "Integration Test Book" }, staffCookie);
    assert.equal(added.response.status, 200);
    const record = (await api("/api/admin/books", undefined, staffCookie)).data.records.find(
      (item: { title: string }) => item.title === "Integration Test Book",
    );
    assert.ok(record);
    assert.equal(
      (await api("/api/admin/books", { id: record.id, title: "Updated Test Book" }, staffCookie, "PUT"))
        .response.status,
      200,
    );
    assert.equal(
      (await api("/api/admin/books", { id: record.id }, staffCookie, "DELETE")).response.status,
      200,
    );
    check("librarian catalog create, read, update, delete", () => {});
    for (const resource of ["clients", "borrowings", "sales"]) {
      assert.equal((await api(`/api/admin/${resource}`, undefined, staffCookie)).response.status, 200);
    }
    const stock = (await owner.query("SELECT stock FROM products WHERE id=1")).rows[0].stock;
    assert.equal(
      (
        await api(
          "/api/admin/products",
          { id: 1, stock: 50, previous_stock: stock + 1 },
          staffCookie,
          "PUT",
        )
      ).response.status,
      409,
    );
    assert.equal(
      (await api("/api/admin/product_sales", { id: 1 }, staffCookie, "DELETE")).response.status,
      405,
    );
    assert.equal(
      (await api("/api/admin/products", { id: 1, price: -1 }, staffCookie, "PUT")).response.status,
      400,
    );
    assert.equal(
      (await api("/api/admin/products", { id: 1, location: "Studio A1" }, staffCookie, "PUT")).response
        .status,
      200,
    );
    const newClient = await api(
      "/api/admin/clients",
      { first_name: "API", last_name: "Client", phone: "+966500009998" },
      staffCookie,
    );
    assert.equal(newClient.response.status, 200);
    const apiCopy = (
      await librarian.query(
        "INSERT INTO book_copies(book_id,shelf_id,copy_code) VALUES(2,1,'API-BORROW') RETURNING id",
      )
    ).rows[0].id;
    const dates = (
      await owner.query(
        "SELECT CURRENT_DATE::text AS start,(CURRENT_DATE+3)::text AS finish,(CURRENT_DATE+4)::text AS invalid",
      )
    ).rows[0];
    assert.equal(
      (
        await api(
          "/api/admin/borrowings",
          {
            client_id: newClient.data.id,
            book_copy_id: apiCopy,
            borrow_date: dates.start,
            due_date: dates.invalid,
            status: "borrowed",
          },
          staffCookie,
        )
      ).response.status,
      400,
    );
    const apiBorrow = await api(
      "/api/admin/borrowings",
      {
        client_id: newClient.data.id,
        book_copy_id: apiCopy,
        borrow_date: dates.start,
        due_date: dates.finish,
        status: "borrowed",
      },
      staffCookie,
    );
    assert.equal(apiBorrow.response.status, 200);
    assert.equal(
      (await api("/api/admin/sales", { client_id: newClient.data.id, book_copy_id: apiCopy }, staffCookie))
        .response.status,
      400,
    );
    assert.equal(
      (
        await api(
          "/api/admin/borrowings",
          { id: apiBorrow.data.id, status: "returned", returned_date: dates.start },
          staffCookie,
          "PUT",
        )
      ).response.status,
      200,
    );
    assert.equal(
      (await api("/api/admin/sales", { client_id: newClient.data.id, book_copy_id: apiCopy }, staffCookie))
        .response.status,
      200,
    );
    assert.equal((await api("/api/admin/sales", { id: 1 }, staffCookie, "DELETE")).response.status, 405);
    assert.equal(
      (await api("/api/admin/borrowings", { id: apiBorrow.data.id, client_id: 1 }, staffCookie, "PUT"))
        .response.status,
      400,
    );
    const clientCsrf = await fetch(base + "/api/admin/clients", {
      method: "POST",
      headers: { Origin: "https://other.invalid", Cookie: staffCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ first_name: "No", last_name: "Access", phone: "+966500009997" }),
    });
    assert.equal(clientCsrf.status, 403);
    check("staff client/borrowing/sale API, returns, validation, immutable history and CSRF", () => {});
    const adminLogin = await api("/api/auth/login", {
      username: "test_admin",
      password: adminPassword,
    });
    assert.equal(adminLogin.response.status, 200);
    const adminCookie = adminLogin.cookie;
    assert.equal((await api("/api/admin/invoices", undefined, adminCookie)).response.status, 200);
    const accountList = await api("/api/admin/user_accounts", undefined, adminCookie);
    assert.equal(accountList.response.status, 200);
    assert.ok(!JSON.stringify(accountList.data).includes("password_hash"));
    assert.equal(
      (
        await api(
          "/api/admin/invoices",
          {
            publisher_id: 1,
            invoice_date: "2026-11-19",
            payment_status: "pending",
            payment_method: "cash",
          },
          adminCookie,
        )
      ).response.status,
      200,
    );
    const invoiceRows = (await api("/api/admin/invoices", undefined, adminCookie)).data.records;
    const invoice = invoiceRows[0];
    assert.equal(
      (
        await api(
          "/api/admin/invoice_items",
          { invoice_id: invoice.id, book_id: 1, quantity: 2, unit_price: 12.5 },
          adminCookie,
        )
      ).response.status,
      200,
    );
    assert.equal(
      (
        await api(
          "/api/admin/invoice_items",
          { invoice_id: invoice.id, book_id: 2, quantity: 1, unit_price: 20 },
          adminCookie,
        )
      ).response.status,
      200,
    );
    check("admin acquisition invoice with multiple items; no credential hashes in JSON", () => {});
    const crossOrigin = await fetch(base + "/api/admin/books", {
      method: "POST",
      headers: {
        Origin: "https://other.invalid",
        Cookie: staffCookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ title: "CSRF" }),
    });
    assert.equal(crossOrigin.status, 403);
    check("cross-origin mutation rejected", () => {});
    await owner.query("UPDATE user_accounts SET is_active=false WHERE username=$1", ["test_librarian"]);
    assert.equal((await api("/api/admin/books", undefined, staffCookie)).response.status, 401);
    check("account deactivation immediately revokes access", () => {});
    await api("/api/auth/logout", {}, adminCookie);
    assert.equal((await api("/api/admin/books", undefined, adminCookie)).response.status, 401);
    check("logout invalidates server session", () => {});
    // This suite never spends API credit; live model checks are test:e2e.
    const missing = await api("/api/chat", { message: "Hello" });
    assert.equal(missing.response.status, 200);
    assert.match(missing.data.answer, /Folio Dune.*book.*stationery/i);
    assert.equal((await api("/api/chat", { message: "x".repeat(501) })).response.status, 400);
    assert.equal((await api("/api/chat", { message: "hello", tools: [] })).response.status, 400);
    assert.equal((await api("/api/chat", { selectedBookId: 1 })).response.status, 400);
    assert.equal((await api("/api/chat", { reset: true })).response.status, 200);
    check("direct chat validation, missing configuration and selection boundaries", () => {});
    const csrfChat = await fetch(base + "/api/chat", {
      method: "POST",
      headers: { Origin: "https://other.invalid", "Content-Type": "application/json" },
      body: JSON.stringify({ message: "hello" }),
    });
    assert.equal(csrfChat.status, 403);
    const loopback = base.replace("localhost", "127.0.0.1");
    for (const origin of [loopback, base]) {
      const response = await fetch(loopback + "/api/chat", {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ message: "hello" }),
      });
      assert.equal(response.status, origin === loopback ? 200 : 403);
    }
    check("cross-origin chat denied and matching loopback origin accepted", () => {});
    process.env.KIOSK_DATABASE_URL = env.KIOSK_DATABASE_URL;
    const { findBooks, getBook, catalogGenres, catalogCounts } = await import("../lib/books");
    const genres = await catalogGenres();
    const affordable = await findBooks({ is_borrowable: true, is_sellable: true, max_price: 70 });
    assert.ok(affordable.length);
    assert.ok(
      affordable.every((book) => Number(book.price) <= 70 && book.is_borrowable && book.is_sellable),
    );
    assert.ok(genres.includes("Programming"));
    for (const filters of [
      { query: "Pythn Programming" },
      { title: "Clen Code" },
      { author: "Adam Chen" },
      { genre: "Science", available_only: true },
      { publisher: "Northstar Academic Press" },
      { genre: "Programming", author: "Maya Bennett", available_only: true, limit: 2 },
      { exclude_genre: "Programming", available_only: true },
    ]) {
      const found = await findBooks(filters);
      assert.ok(found.length, JSON.stringify(filters));
      for (const book of found) {
        assert.deepEqual(
          book,
          (await reader.query("SELECT * FROM public_catalog WHERE id=$1", [book.id])).rows[0],
        );
        if (filters.available_only) assert.ok(book.available_count > 0);
        if (filters.genre) assert.equal(book.genre, filters.genre);
        if (filters.exclude_genre) assert.notEqual(book.genre, filters.exclude_genre);
      }
    }
    assert.equal((await getBook(1))?.authors[0], "Maya Bennett");
    assert.deepEqual(await findBooks({ query: "'; DROP TABLE books; --" }), []);
    assert.deepEqual(await findBooks({ query: "9789999999999" }), []);
    assert.deepEqual(await findBooks({ genre: "NoSuchGenre" }), []);
    assert.deepEqual(await findBooks({ genre: "Science", page_count: 50 }), []);
    assert.equal((await findBooks({ genre: "Science", page_count: 240 }))[0]?.id, 5);
    check(
      "real PostgreSQL tools: typo tolerance, combined filters, availability, exclusions and injection",
      () => {},
    );
    const catalogSeed = await readFile("database/catalog-seed.sql", "utf8");
    await owner.query(catalogSeed);
    const seededBooks = (await owner.query("SELECT count(*) AS books FROM books")).rows;
    await owner.query(catalogSeed);
    assert.deepEqual((await owner.query("SELECT count(*) AS books FROM books")).rows, seededBooks);
    check("expanded mock catalog is idempotent and preserves existing records", () => {});
    const counts = await catalogCounts(0, 2);
    const expected = (
      await owner.query(`SELECT
      (SELECT count(*) FROM books)::integer AS total_titles,
      count(*)::integer AS total_copies,
      count(*) FILTER (WHERE status <> 'sold')::integer AS held_copies,
      count(*) FILTER (WHERE status = 'available')::integer AS available_copies,
      count(*) FILTER (WHERE status = 'borrowed')::integer AS borrowed_copies,
      count(*) FILTER (WHERE status = 'reserved')::integer AS reserved_copies,
      count(*) FILTER (WHERE status = 'unavailable')::integer AS unavailable_copies,
      count(*) FILTER (WHERE status = 'sold')::integer AS sold_copies FROM book_copies`)
    ).rows[0];
    const { titles, next_offset, ...totals } = counts;
    assert.deepEqual(totals, expected);
    assert.equal(titles.length, 2);
    assert.equal(next_offset, 2);
    const recommendations = await findBooks({ available_only: true, limit: 5, offset: 0 });
    const moreRecommendations = await findBooks({ available_only: true, limit: 5, offset: 5 });
    assert.equal(recommendations.length, 5);
    assert.equal(moreRecommendations.length, 5);
    assert.ok(
      moreRecommendations.every((book) => !recommendations.some((previous) => previous.id === book.id)),
    );
    assert.equal((await findBooks({ available_only: true, limit: 15 })).length, 15);
    const firstBatch = await findBooks({ available_only: true, limit: 5, offset: 0 });
    const secondBatch = await findBooks({ available_only: true, limit: 5, offset: 5 });
    assert.equal(firstBatch.length, 5);
    assert.equal(secondBatch.length, 5);
    assert.ok(secondBatch.every((b) => !firstBatch.some((first) => first.id === b.id)));
    assert.equal((await findBooks({ available_only: true, limit: 15 })).length, 15);
    const seen: number[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      const page = await catalogCounts(offset, 50);
      assert.equal(page.total_titles, expected.total_titles);
      for (const title of page.titles) {
        seen.push(title.id);
        const physical = (await owner.query("SELECT status FROM book_copies WHERE book_id=$1", [title.id]))
          .rows;
        assert.equal(title.total_copies, physical.length);
        assert.equal(title.held_copies, physical.filter((c) => c.status !== "sold").length);
        const due = (
          await owner.query(
            `SELECT min(br.due_date)::text AS date FROM borrowings br
          JOIN book_copies c ON c.id=br.book_copy_id WHERE c.book_id=$1 AND br.status='borrowed'`,
            [title.id],
          )
        ).rows[0].date;
        assert.equal((await getBook(title.id))?.next_return_date, due);
      }
      offset = page.next_offset;
    }
    assert.equal(new Set(seen).size, expected.total_titles);
    const beyond = await catalogCounts(expected.total_titles, 20);
    assert.deepEqual(beyond.titles, []);
    assert.equal(beyond.next_offset, null);
    assert.equal(beyond.total_copies, expected.total_copies);
    check(
      "public inventory counts match base tables across all pages; expected returns use nearest active due date",
      () => {},
    );
    await testKiosk(base);
    check("shared kiosk reset, old chat cookie, inactivity, failed reset retry and Back navigation",()=>{});
    await testRetail(base, owner, reader, adminPassword);
    check("retail inventory, checkout, privacy, dashboard and mobile studio", () => {});
    await testLibrary(base, reader);
    check(
      "immersive room, real catalog, camera controls, accessible details, performance and WebGL fallback",
      () => {},
    );
    const checkoutLogin = await api("/api/auth/login", { username: "test_admin", password: adminPassword });
    await testCheckout(base, owner, rolePools.kiosk_auth, reader, checkoutLogin.cookie);
    check(
      "complete checkout workflows, database updates, duplicates, authorization, QR, PDF and browser receipts",
      () => {},
    );
    // End pools opened by library code too.
    const globalState = globalThis as unknown as { kioskPools?: Record<string, Pool> };
    await Promise.all(Object.values(globalState.kioskPools || {}).map((pool) => pool.end()));
  } catch (error) {
    console.error("Integration failure:", error);
    throw error;
  } finally {
    console.log("Stopping isolated test services.");
    if (server) {
      server.kill();
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    await Promise.all(pools.map((pool) => pool.end()));
    if (process.platform === "win32") {
      const binaryPackage = "@embedded-postgres/windows-x64";
      const { pg_ctl } = await import(binaryPackage);
      await promisify(execFile)(pg_ctl, ["stop", "-D", databaseDir, "-m", "fast", "-w"], {
        windowsHide: true,
      });
    } else await cluster.stop();
    await mkdir("reports", { recursive: true });
    await writeFile(
      "reports/integration-results.json",
      JSON.stringify({ date: new Date().toISOString(), passed: results }, null, 2),
    );
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
