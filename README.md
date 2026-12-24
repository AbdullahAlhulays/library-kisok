# Folio Dune

[Live demo](https://library-kiosk-eight.vercel.app)

Folio Dune is a fictional library and stationery counter built as a freelance portfolio project. A visitor can explore a 360° room, search the catalog, ask a question in Arabic or English, borrow or reserve a copy, or make a simulated purchase. The staff desk handles circulation and inventory. No real payment is taken.

![Folio Dune reading room](docs/kiosk.png)

Choose **العربية** for the Arabic interface or **English** to switch back. This preference survives a refresh. Prices are in Saudi riyals. Use fictional customer details only.

[Arabic room](docs/library-ar.png) · [Arabic mobile shelves](docs/supplies-ar.png) · [Color options](docs/atlas-ar.png) · [Three-minute demonstration and screenshots](PORTFOLIO.md) · [Stationery studio](docs/studio.png) · [Mobile kiosk](docs/mobile.png) · [Staff desk](docs/dashboard.png) · [Presenter guide and ER diagram](PROJECT_EXPLAINED.md) · [Test evidence and limitations](VERIFICATION.md)

## Local setup

Use Node.js 24, npm and Google Chrome. The first installation needs internet access for dependencies. The local database uses the bundled PostgreSQL 18 binaries, including the platform-specific optional package. Use a normal user account.

```sh
npm ci
npm run db:local
```

Leave that terminal open. In another terminal run `npm run dev`, then open [the kiosk](http://localhost:3000). Use `npm.cmd` on Windows if PowerShell blocks npm scripts. Stop the database with Ctrl+C in its terminal. The database is preserved for the next start.

On the first run, the script creates an isolated cluster on 127.0.0.1 port 55433, generates role passwords, writes four application URLs to `.env.local` and seeds fictional data. Fresh local installations have 66 titles and 199 stationery products in eight departments. It refuses to replace conflicting database URLs. Keep `.cache/local-database.json`, the local cluster and all environment files private. The example file documents the settings for manual installations. Do not copy its placeholder URLs before using the automatic setup.

For a shared kiosk set `KIOSK_SHARED_DEVICE=1` in `.env.local` and restart the app. This disables PDF downloads in both the interface and API. Use a managed browser with autofill, saved passwords, saved print files and history access disabled. Restrict print destinations to the intended printer. Use a separate staff workstation or browser profile. Staff sessions have an eight-hour ceiling and require explicit sign-out.

For a rehearsed local demonstration use `npm run build` then `npm start -- --hostname 127.0.0.1` instead of the development server. Open http://localhost:3000. Keep the database running. An optional `KIOSK_LOCAL_PORT` overrides 55433 for a second **separate** copy. Set it consistently in all terminals for that copy before initialization.

The optional server variable `DeepSeek_API` enables language interpretation. Leave it empty for local search. `DEEPSEEK_MODEL` defaults to `deepseek-flash`. Restart Next.js after changing either. A configured provider receives the question, public result titles and limited search context. Avoid personal details in chat. Use synthetic contact information for demonstration checkouts.

### First staff account

No passwords are seeded. On the local fixture, employee 1 is an administrator and employee 2 is a librarian. Pick a unique lowercase username and a 12–128 character password. With the local database running, use a separate PowerShell terminal.

```powershell
$env:INITIAL_EMPLOYEE_ID = "1"
$env:INITIAL_USERNAME = Read-Host "New staff username"
$env:INITIAL_PASSWORD = [System.Net.NetworkCredential]::new("", (Read-Host "New password" -AsSecureString)).Password
try { npm.cmd run create-account } finally {
  Remove-Item Env:INITIAL_PASSWORD, Env:INITIAL_USERNAME, Env:INITIAL_EMPLOYEE_ID
}
```

Sign in at [the staff desk](http://localhost:3000/login). An admin can add accounts for other employees in User Accounts. In the dashboard, choose a record type, search for the related entry and use its ID in linked forms. Staff sales and completed transactions cannot be edited or deleted through the dashboard.

## How the pieces fit

```mermaid
flowchart LR
  K[Visitor browser] --> N[Next.js App Router]
  S[Staff browser] --> N
  N --> C[Assistant and catalog]
  C -->|optional structured intent| D[DeepSeek]
  C -->|reader| V[Public PostgreSQL views]
  N -->|auth pool| F[Login, checkout and receipt functions]
  N -->|verified staff role| M[Staff queries]
  V --> P[(PostgreSQL)]
  F --> P
  M --> P
```

| Directory | Responsibility |
| --- | --- |
| `app/` | Pages, HTTP routes, styles, favicon and metadata |
| `components/` | Staff desk, checkout, chat, receipt and library dialogs |
| `lib/` | Server queries, validation, access control, assistant, room layout and Three.js rendering |
| `database/` | Baseline, numbered migrations, permissions and fictional seeds |
| `scripts/` | Setup, account creation and database/browser checks |
| `tests/` and `data/` | Unit tests, original mocked protocol harness and all 197 historical questions |
| `docs/` | Selected screenshots from test data |

For an existing local installation, start the database, run `npm run db:migrate` and rebuild before starting the new version. Migration 005 adds bilingual product copy, variant groups, colors and Arabic receipt snapshots. It adds no tables. The 181 additional sample products are inserted once. Existing stock and prices are preserved. Staff can fill in both names and descriptions, use the same family for related colors and give each variant its own stock, price and location.

The stack is Next.js 16.4.6, React 19.3, TypeScript, CSS with Tailwind, Three.js, PostgreSQL with pg, native fetch, QRCode and Playwright. The application uses four pools of up to five connections each. No external AI framework or additional service is required.

## Deployment checklist

1. Install dependencies with `npm ci` before running any scripts. Use a long-lived Node host with Chrome and a dedicated PostgreSQL database. Configure TLS, backups and a migration owner allowed to create roles and install pg_trgm and btree_gist. The permission script revokes public grants across the dedicated schema.
2. For a fresh portfolio installation, use an owner session to execute `database/schema.sql` then `database/seed.sql` with stop-on-error enabled. For the existing kiosk, back up first and skip the baseline and seed. Set `SETUP_DATABASE_URL` only in the setup terminal. Run `npm run db:migrate`. Add `-- --seed-catalog` for the extended demo catalog on a fresh fixture. The local helper already handles this.
3. In psql use `\password` for each of kiosk_reader, kiosk_auth, kiosk_librarian and kiosk_admin. Put the corresponding URLs in the host secret manager using the names in [.env.example](.env.example). Encode special characters in credentials. Provision the first account using the owner URL and the variables above. Remove owner and provisioning variables before starting the web app.
4. Run `npm ci`, `npm run build` and `npm start`. Set `KIOSK_INTERNAL_ORIGIN` to a trusted loopback address for PDF generation if the default port differs. Terminate HTTPS at a trusted reverse proxy, preserve the public host and protocol, and block direct access to the application port. Production cookies are Secure.
5. Verify the public catalog, staff sign-in, a simulated transaction, receipt access from a second browser and PDF rendering. Monitor rejected requests, database capacity and provider availability. No deployment has been performed.

For a future client preview, restrict access to invited visitors, use a disposable database with fictional records, keep management pages behind separate staff authentication and remove demo data when the preview ends. Keep credentials and request bodies out of logs. Configure a managed terminal for unsupervised use.

This is a demonstration dataset. The first circulation and retail migrations add sample records. For a commercial installation, separate demo seeding, configure actual policies, implement identity and payment verification, and define data retention before accepting real customer data.
