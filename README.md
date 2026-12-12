# Library Information Kiosk

An immersive 360-degree library with a live PostgreSQL catalog, a floating DeepSeek assistant, private book checkout, and the existing staff management interface. All sample records, including authors of familiar-sounding titles, are fictional assessment data.

## Run locally

Requires Node.js 22+, npm and PostgreSQL 16+ with pg_trgm and btree_gist. On Windows use npm.cmd if PowerShell blocks npm.ps1.

Run npm install, then npm run db:local in one terminal. The local helper starts real PostgreSQL on 127.0.0.1:55433, preserves records in .cache/local-postgres, and adds role-specific URLs to the gitignored .env.local without replacing other settings. Keep it running. It never reseeds the original catalog. It applies the circulation migration atomically on first upgrade, including isolated demonstration copies and fictional clients. For the assistant, add your secret to the existing .env.local:

```dotenv
DeepSeek_API=your_key_here
# Optional; defaults to deepseek-flash
# DEEPSEEK_MODEL=deepseek-flash
```

Never prefix the key with NEXT_PUBLIC_. It is used only in server-only lib/deepseek.ts and is never returned or logged. Restart Next.js after changing settings. Run npm run dev and open http://localhost:3000. Missing API configuration produces a friendly service error; staff login and public catalog APIs remain independent of DeepSeek. Production: npm run build, then npm start behind HTTPS.

For an independently installed PostgreSQL server, follow the manual setup below.

Requires Node.js 22+, npm, and PostgreSQL 16+ with permission to install `pg_trgm` and `btree_gist`. On Windows use `npm.cmd` if PowerShell blocks `npm.ps1`.

```sh
npm install
```

Create a dedicated database and run these scripts **once on a fresh database**, using its owner (with extension installation and CREATEROLE privileges):

```sh
createdb library_kiosk
psql -v ON_ERROR_STOP=1 -d library_kiosk -f database/schema.sql
psql -v ON_ERROR_STOP=1 -d library_kiosk -f database/seed.sql
# Set SETUP_DATABASE_URL to the owner connection in your environment.
npm run db:migrate
```

In an interactive owner `psql` session, set unique passwords without putting them in SQL files or shell history:

```text
\password kiosk_reader
\password kiosk_librarian
\password kiosk_admin
\password kiosk_auth
```

For a new installation, copy `.env.example` to `.env.local`; for an existing installation, edit its current file. Fill the four role-specific connection strings and URL-encode special characters in passwords. Use a dedicated database; the permission script deliberately revokes PUBLIC access in its public schema. The application must not connect as its owner or a superuser. Use TLS connection settings appropriate to your database when hosting remotely.

Create the first accounts using environment variables (or temporary entries in the gitignored `.env.local`): `SETUP_DATABASE_URL` (owner connection), `INITIAL_USERNAME` (lowercase), `INITIAL_PASSWORD` (12–128 characters), and `INITIAL_EMPLOYEE_ID`. Seed employee 1 is admin; employee 2 is librarian. Run once for each desired employee:

```sh
npm run create-account
```

Remove the setup URL and initial password from your environment afterward. No usable passwords or login accounts are shipped. Admins can subsequently create and disable accounts through the protected staff page.


## Architecture and security

The floating React assistant posts to app/api/chat/route.ts. lib/chat.ts sends a concise system prompt, up to six recent exchanges (6,000 characters total), selected book ID, ordered search IDs/titles and recent filters to DeepSeek's official Chat Completions endpoint. It uses native fetch, deepseek-flash by default, non-thinking mode, and no AI SDK. Database contents and provider responses are treated as untrusted data.

The model can call only:

- search_books: title, ISBN/topic keywords, author, publisher, exact genre, excluded genre, page count, availability, borrowing/sale eligibility, maximum price in SAR and paginated limits up to 100. Recommendations default to five, ask whether the visitor wants more, and advance the saved offset for subsequent batches. Explicit requested counts override the default. Also handles recommendations by filtering available books. Conditions combine with AND; pg_trgm provides catalog spelling tolerance.
- get_book_details: public metadata, authors, current copy availability and shelf locations for a numeric book ID. This also selects the book for follow-ups without changing search result order.
- list_available_genres: actual catalog genres.
- get_catalog_counts: exact whole-library title/copy totals and paginated per-title copy counts, including availability and status breakdowns. Current holdings exclude sold copies. Individual book results also expose full copy counts independently of the truncated location list. Expected returns use the earliest due date of currently borrowed copies, without borrower information.
- end_conversation: clears context when the visitor finishes; no database access.
- reply: finishes the answer and selects which retrieved books appear as cards. Only IDs retrieved in the current turn are accepted. This keeps excluded candidates and ambiguous references out of displayed results. Greetings and clarification can finish in one call without a database lookup. When the lookup budget is exhausted, the final request disables tools and requests the same answer/card fields as JSON, validated by the existing reply schema.

lib/chat-tools.ts rejects unknown tools, unexpected fields, invalid types, oversized strings and out-of-range numbers. lib/books.ts uses parameterized SQL through the existing public reader, which can select only public_catalog. The model never receives SQL, connection strings, staff sessions, client details, transaction history, employee data or permissions, and cannot execute arbitrary SQL or change records. Authorization remains in the existing backend and PostgreSQL roles, including when staff use the public chat.

Each turn allows at most three tool rounds plus one final response, eight tool executions total, four tools per provider response, 4,000 output tokens per request, a 20-second provider timeout and a 45-second turn deadline. Identical lookups are reused only within that turn, so availability is refreshed on later questions. Public chat limits are 60 requests/minute and four concurrent requests process-wide, including resets and new cookies; an active session accepts one question at a time. Input is limited to 500 characters and JSON bodies to 16,000 bytes. Provider bodies and DB errors never reach the visitor.

Opaque HttpOnly/SameSite=Strict cookies isolate visitor contexts. Context expires after 15 idle minutes; the UI resets after 10 minutes. Reset and the model's end tool discard all history, selection and filters. Simple thanks keeps context. Public tabs in the same browser share their cookie. Like the existing staff session implementation, this app requires one long-running Node.js instance; restart clears sessions and context. Rate limits are also per process.

Books and authors have a composite-key junction. Copies own their shelf and availability. Employees reference fixed admin/librarian roles; each has at most one account. Acquisition invoices contain multiple book line items. Restricted foreign-key deletion preserves acquisition history. There is no redundant book shelf or role salary column. Publishers expose only their name through the public view.

The public DB login can select only the catalog view. Librarians and admins can manage clients and create circulation transactions; only admins can manage internal employee and acquisition records. The isolated authentication login can invoke only narrow security-definer lookup functions, and cannot select tables. Server authorization rechecks active status and employee role on every protected request. Passwords use salted scrypt (N=32768, r=8, p=1); session tokens have 256 bits of randomness, are hashed in server memory, and use HttpOnly/SameSite=Strict cookies (Secure in production). Login attempts are limited per username. Mutations require the same Origin as the request URL. Behind a reverse proxy, preserve the original application origin/host.

The staff page supports catalog, author relationships, shelves, and copies for librarians; admins also manage employees, accounts, and internal invoices. Role names are deliberately fixed. Forms display up to 200 rows and accept related record IDs. Delete and recreate a book-author relationship to change its composite key. Invoices here are acquisition records, not student payments.



## Borrowing and client sales

The final database has 14 application tables: the original 11 plus `clients`, `borrowings`, and `sales`. `database/schema.sql` is the baseline; `database/migrations/001-circulation.sql` completes the circulation schema. `002-checkout.sql` adds private client checkout and receipts. `003-public-return-dates.sql` adds the earliest expected return date of a currently borrowed copy to the public catalog, without client identities or transaction records. Existing installations run `npm run db:migrate` as the database owner (use `SETUP_DATABASE_URL` for nonlocal databases). Local startup also applies it. The transaction takes an advisory lock, preserves original records, prices every existing book, seeds fictional clients with four separate demonstration copies, and refreshes permissions. Repeating it preserves transactions and prices. Column presence records the applied upgrades without an additional migration table.

Borrowing dates are calendar dates in the database timezone. `borrow_date` is inclusive and `due_date` is exclusive; duration must be one to three days. For example, November 24 to November 27 is three days, and the next reservation can start November 27. Reservations start today or later. Checkout must occur within the selected dates; overdue checkouts keep holding the copy until staff record the actual return. Reserved copies remain reserved until checkout or cancellation, including missed reservations. Staff must cancel expired reservations explicitly. A future reservation holds the copy against sales, while other nonoverlapping reservations can still be recorded. Returning a copy releases it unless another reservation holds it.

PostgreSQL exclusion constraints prevent overlapping active date ranges. Copy row locks serialize checkout, return, reservation, cancellation, and sales; circulation writes require READ COMMITTED (the application's default). Sold copies stay sold permanently. Book/copy eligibility and availability are checked in the same transaction. Sale prices are snapshots of the current catalog price in SAR, assigned by PostgreSQL. Sale and borrowing history cannot be deleted or reassigned; completed borrowings and sales cannot be edited. Acquisition invoices retain their existing purpose.

The existing authenticated `/api/admin/[resource]` backend supports these additional resources without changing the UI:

| Resource | Operations | Writable fields |
| --- | --- | --- |
| `clients` | GET, POST, PUT, DELETE (only without history) | first_name, last_name, phone, email |
| `borrowings` | GET, POST | client_id, book_copy_id, borrow_date, due_date, status (reserved by default or borrowed) |
| `borrowings` | PUT | id, status, returned_date |
| `sales` | GET, POST | client_id, book_copy_id, optional sale_date (today only) |

Use PUT to check out a reservation (`status: "borrowed"`), cancel a reservation (`status: "cancelled"`), or return a checkout (`status: "returned"`, `returned_date: "YYYY-MM-DD"`). PUT updates only supplied fields. Phone numbers use international format such as `+966500000901`, enforced uniquely in PostgreSQL. New books default to SAR 49 and allow borrowing and sale; the API also accepts `price`, `is_borrowable`, and `is_sellable`. Client records and transaction history require an active librarian/admin session, with same-origin protection on writes. Public and authentication database roles cannot read these tables. DeepSeek remains read-only and receives only catalog prices, eligibility, copy status, and locations. It cannot arrange transactions or inspect client records.

## Client checkout and receipts

Available book cards now have Buy and Borrow links. Both use `/checkout/[bookId]?type=purchase|borrowing`, sharing the client form, catalog cover, summary, and processing state. Existing catalog records have no cover artwork, so checkout and receipts use a reusable title-based catalog cover. These checkout pages remain separate from the immersive reading room.

Purchases ask for full name, email, international phone number, and address, then offer Visa / Mastercard, Apple Pay, Mada, or Cash. All four are explicitly simulated: no gateway, actual charge, or card details. Borrowing is free, uses Riyadh calendar dates, and requires a return date one to three days after the borrowing date. Future borrowing dates create reservations; today's date checks out the selected copy.

`POST /api/checkout/session` creates a private, HttpOnly, SameSite=Strict guest cookie using the existing cookie settings. `POST /api/checkout` validates input and calls a narrowly authorized PostgreSQL function through the existing authentication pool. It selects and locks an eligible copy, validates the current catalog price and dates, saves the client and transaction atomically, and updates inventory through the existing triggers. A UUID confirmation key plus a request fingerprint makes simultaneous clicks and retries return the same reference, including after a page refresh. The UI waits at least three seconds before showing a result and displays success only after the database commits. Browser storage contains only the retry key, never client details.

A submitted phone number is not proof of client identity. New client profiles are saved; existing profiles are preserved. Each transaction stores a private snapshot of the submitted contact/address details and book title. Existing invoices therefore keep their original details even if a client profile, title, or catalog price changes. Sales retain their historical price. Purchase references start with `PUR-`; borrowing references start with `BRW-`. Publisher acquisition invoices are unchanged.

`/receipts/[reference]` reads the actual transaction record, requiring the matching guest cookie. A reference alone grants no access. Access expires one hour after the transaction; Return to Library clears the cookie and browser retry keys. The shared receipt includes a locally generated QR containing the reference only, Print, and an authenticated PDF download. Staff transaction endpoints omit access hashes and retry metadata. Neither the public catalog role nor DeepSeek can access client records or receipts.

PDF downloads reuse the same HTML and print styles in headless Google Chrome through the project's existing Playwright dependency, now a runtime dependency. **Install Google Chrome on the application server.** `KIOSK_INTERNAL_ORIGIN` can specify the server's internal origin; it defaults to `http://127.0.0.1:${PORT:-3000}`. PDF rendering accepts only this configured origin, forwards the guest cookie only to it, disables JavaScript and external requests, and limits concurrent renders to two. The only new runtime library is `qrcode`; `jsqr` is a test-only QR decoder.

Run `npm run db:migrate` to apply the checkout upgrade without reseeding or adding tables. The schema remains at 14 application tables. No new database connection credentials are required.

## Immersive reading room

The homepage is a stationary, first-person Three.js room with eight or more adjoining wooden bookcases, four shelf levels, pale backs, and upright front-facing covers. Drag or swipe to look around continuously; rotation buttons and the Left/Right keys provide accessible alternatives. Scroll the mouse wheel up over a book to center and zoom into it, and down to zoom out, without Ctrl. Zooming out restores the level view. Department plaques identify each section. Every shelf level has eight book positions; seeded random placement varies occupancy and spacing across all four levels while staying stable on reload. White side panels and inset book positions separate neighboring bookcases. There is no camera translation. Browse titles opens a keyboard-accessible catalog, including on devices without WebGL.

Run `npm run db:migrate -- --seed-catalog` to add 56 fictional demonstration titles and three physical copies per title. The seed can be repeated without changing existing books, prices, copies, or transactions. It creates no additional tables. Local PostgreSQL setup explicitly uses UTF-8 so Arabic client details are supported. The existing Windows-1252 local database was copied to UTF-8 with every existing row verified; the owner-only original backup is `library_kiosk_win1252_backup_20261124`, and a dump remains in the gitignored project cache.

`GET /api/catalog` returns only public catalog rows with available physical copies, with caching disabled. Each title is placed once; multiple available copies do not create duplicate display books. Shelf positions are generated from the returned records, and unused slots remain empty. The catalog refreshes every five seconds while visible, on returning to the tab, and after closing book details. A title stays visible while any copy is available; the last purchase or borrowing removes it, and a returned available copy restores it. Returning from a receipt reloads current inventory immediately. A transaction's existing backend validation is still authoritative.

`GET /api/books/[id]/cover` serves an escaped, title-based SVG from the actual catalog record, with higher resolution and larger, high-contrast titles for zooming. One shared generator supplies 3D textures, detail panels, checkout, and receipts. No external image service or frontend-only catalog records are used. No uploaded cover artwork is present in the existing database.

Selecting a visible cover by mouse/touch opens a native modal with refreshed book details, current price and availability. Closing it preserves the viewing direction. The existing Borrow and Buy checkout pages handle dates, private receipts, and all PostgreSQL rules. Checkout accepts Saudi mobile numbers beginning with `05` and normalizes them to `+966` before saving, retaining phone uniqueness. The left-side “Any help?” robot opens the existing assistant beside a standing robot, with its input anchored at the bottom. Chat results use two compact cards per row on desktop and mobile. Selecting a card opens the same refreshed book details and Buy/Borrow checkout as selecting a shelf cover, while preserving the chat selection for follow-up questions. The assistant can report aggregate expected return dates, clearly identify overdue books, and say when a date is unknown. Borrower identities remain private. Conversation and reset behavior are preserved. Staff Login remains in the upper-right corner.

The only additional runtime dependency is `three`; React Three Fiber and a controls package are unnecessary. The scene uses shared low-polygon geometry, generated wood textures, baked shelf shading, no real-time shadow maps, and a pixel ratio capped at 2. It renders only during interaction, loading, or resizing, and stops rendering when still or hidden. GPU resources and listeners are released on unmount. The layout and controls are small independent modules under `lib/`, with UI components in `components/library/` and styles in `app/library.css`.

## Verification

- npm test: deterministic tool validation, bounded orchestration, context, passwords, rate limits and mocked provider failures. These are not live API results.
- npm run test:integration: isolated real PostgreSQL cluster plus Next.js on ports 55432/3100. Checks migration preservation and reruns, three-day limits, exclusion constraints, six concurrent transaction scenarios, sale history, client privacy, roles, public catalog, direct API authorization, staff login/CRUD/deactivation/logout and real SQL tools. Also checks real canvas book selection, full-circle mouse/touch/keyboard rotation, unique catalog placement, view restoration, rendering at rest, responsive widths and WebGL fallback. Runs complete browser purchase and borrowing from compact chat cards through shared book details, all simulated payment methods, duplicate confirmations, guest privacy, QR decoding, PDF downloads, print and responsive receipt checks. Verifies last-copy removal for both transaction types, aggregate return dates, and shelf restoration after a return. The model response is mocked only for these isolated chat UI checks; catalog records and checkout use real PostgreSQL. DeepSeek is explicitly disabled; no billing.
- npm run test:seed: isolated PostgreSQL seed preservation regression on port 55434.
- npm run test:e2e: real DeepSeek and the configured local PostgreSQL database, using a separate Next.js instance on port 3101. Read-only base-table queries verify every returned card and tool record. The default sample includes all 20 previous failures, all six multi-turn conversations, and representative field questions. Adds reset/isolation, unauthorized requests, combined constraints, and Chrome browser checks at 1366/1920 widths. Requires the project's existing local database and installed Chrome. Reports failures with a nonzero exit status. No simulated responses are counted as live successes.
- npm run test:e2e -- --all: explicitly opt into all retained behavioral cases and added regressions, with API usage billed by DeepSeek. Classification labels have been replaced with answer/tool expectations. Some old cases that demanded clarification for multiple questions are now answerable.
- npm run test:e2e -- --recheck: re-evaluate saved real provider responses against independent current database records after an assertion change, without spending additional API credit. The report records the reassessment and original summary.
- npm run lint; npm run typecheck; npm run build.

See reports/deepseek-verification.md for actual results and limitations, and reports/deepseek-e2e.json for per-case answers and tool traces. Production never exposes diagnostic traces. Previous validation artifacts are preserved in the gitignored .cache/legacy-nlp archive; they are not used by the application. The downloaded model cache and installed ONNX runtime residue were removed. reports/previous-conversations.json records only the historical 176/196 result and the 20 failed questions.
