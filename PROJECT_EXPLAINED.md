# Presenting Folio Dune

**A short introduction**

“I built Folio Dune to show how a library can run lending and a small stationery counter from one kiosk. You can walk through the collection, ask in English or Arabic, and complete a simulated checkout. The interesting part is what happens if two visitors want the last item. PostgreSQL decides which purchase can finish, and the staff desk reflects that decision.”

## A three-minute walkthrough

1. Open the reading room. Drag to rotate, use the arrow controls or open **Find a book**. The room displays each currently available title once. The room reuses geometry and generates book covers locally. The list still works without 3D.
2. Ask “Where is Python Programming?” and compare the answer to the shelf details. A title is the catalog description. A copy is a single object on a shelf. One title can have several copies, each with a different status.
3. Choose **Borrow** for one to three days. A future start creates a reservation. The return day is exclusive, so a later reservation can begin on that date. Staff check out reserved copies, cancel reservations and record returns. A missed reservation is cancelled once its due date arrives, on the next catalog, circulation-management or checkout request after the 30-second sweep interval. Loans stay borrowed until returned.
4. Open **Stationery**, pick a notebook and set a quantity. Use fictional contact details, select a simulated payment method and confirm. Print the receipt or download a PDF on a personal device. Use **Return to Library** to revoke access. The receipt screen also starts a two-minute timer. The QR code contains only a reference.
5. Sign into **Staff Login** and search Products and Product Sales. Show how reducing the stock and retaining a record of what the customer paid are separate responsibilities.

## Where the data goes

Next.js sends React components to the browser. Requests go to route handlers under `app/api`. The browser never connects directly to PostgreSQL. During checkout, the server validates the request, checks the same-origin header and hashes a random checkout cookie. It sends the validated facts, a request UUID and hashes to one database function.

For a book, the function locks an eligible copy. Constraints reject overlapping active date ranges and duplicate sales. Triggers synchronize the copy status and snapshot the sale price. For supplies, one conditional update subtracts units only when stock covers the order and the quoted price still matches. A waiting buyer sees the newly committed balance. If the sale insert fails, PostgreSQL rolls back the whole operation.

The request UUID identifies one confirmation. A transaction lock serializes retries across book and product checkout. An identical retry from the same session gets the original reference. Changed details or a different session cause a conflict. Two intentionally different UUIDs are separate orders. Editing inventory also checks the previously displayed stock to avoid overwriting a recent sale.

A phone number links a guest to an existing customer record. It never authorizes viewing that profile. The receipt uses details submitted for that transaction. The server checks the reference, cookie hash, active checkout session and receipt age on each request. A receipt is accessible through the app for at most two minutes. The screen uses `/receipts/current` so the transaction reference stays out of browser navigation history.

**End visit** clears the chat context, revokes the checkout token in PostgreSQL and discards pending form data and retry keys. Two minutes of inactivity trigger the same reset. The receipt has an absolute two-minute timer. If the network is down, a cover hides the screen and retries. A blocked reset stays blocked until the server responds. **New chat** clears just the conversation.

## Database map

Every table uses `id` as the primary key except `book_authors`, which uses the pair of foreign keys, and `request_limits`, which uses `bucket`. The arrows below name the foreign key on the child table. Only Books can omit its publisher.

```mermaid
erDiagram
  publishers o|--o{ books : publisher_id
  books ||--o{ book_authors : book_id
  authors ||--o{ book_authors : author_id
  books ||--o{ book_copies : book_id
  shelves ||--o{ book_copies : shelf_id
  roles ||--o{ employees : role_id
  employees ||--o| user_accounts : employee_id
  publishers ||--o{ invoices : publisher_id
  invoices ||--o{ invoice_items : invoice_id
  books ||--o{ invoice_items : book_id
  clients ||--o{ borrowings : client_id
  book_copies ||--o{ borrowings : book_copy_id
  clients ||--o{ sales : client_id
  book_copies ||--o| sales : book_copy_id
  clients ||--o{ product_sales : client_id
  products ||--o{ product_sales : product_id
  request_limits {
    text bucket PK
    int hits
    timestamptz expires
  }
```

| Table | What it represents |
| --- | --- |
| publishers | Publishing organizations and their private contact details |
| books | One title or edition, with a price and lending and selling flags |
| authors | People credited as writers |
| book_authors | The link that lets a title have several writers and each writer have several titles |
| shelves | Unique physical row and column pairs |
| book_copies | Individually tracked books with a code, location and status |
| clients | Guest contact records, unique by normalized phone number |
| borrowings | Reservations, pickups, due dates, returns and cancellations |
| sales | One permanent sale per physical copy, including its historical price |
| products | One row per sellable variant with two names and descriptions, a shared family, optional shade, SAR price, stock and a shelf code |
| product_sales | One product per order with quantity, original English and Arabic names, unit price, customer and receipt fields |
| roles | Fixed administrator and librarian roles |
| employees | Staff details and role assignment |
| user_accounts | Staff authentication, salted scrypt hashes, active state and current session hash |
| invoices | Confidential purchases from publishers |
| invoice_items | Books, quantities and acquisition costs for each invoice |
| request_limits | Rate counters and temporary checkout token hashes that expire automatically |

The original 14 tables remain. The two retail tables use normal foreign keys. The seventeenth table holds short-lived operational entries. The existing book receipt JSON is a historical snapshot. Relationships remain in columns. A supply location is a label such as Studio B1, so a pen requires neither a book copy nor a lending record.

## Who can do what

Visitors can search public catalog views and confirm their own checkout. A librarian manages the catalog, author links, shelves, stock, clients and circulation. Both staff roles can record book sales and inspect transactions. Product sales originate at checkout. Admins alone manage employees, accounts, role assignments and confidential publisher invoices. The API rechecks each active staff session, then uses the matching database role. A new login replaces the previous session on that account.

DeepSeek receives a question and limited public context. It proposes a structured intent. The server checks the allowed fields, ranges and types. Prices, stock, shelf positions and titles come from fixed parameterized queries using the public reader. Customer text and model output cannot choose SQL, modify stock or fetch a staff record. The server writes the answer from retrieved rows and known policy text. When the provider fails, local search uses catalog names, PostgreSQL similarity, simple language rules and Arabic and Saudi vocabulary, budget rules and quantity checks. Complex phrasing is a limitation.

## How the bilingual display works

The language button writes a year-long preference cookie. Next.js reads it when rendering the page and sets the language and reading direction. Refreshing server components keeps local form state. A visitor reset still removes customer data. The PDF renderer receives the same language preference alongside its existing receipt authorization.

`lib/arabic.ts` pairs each demonstration book title and description with Arabic copy. Editing the source text stops that translation from matching. Covers retain the original published title. Product translations live in PostgreSQL and can be edited from Products. Each family links only variants of the same design and size. The assistant queries that family again for color follow-ups and omits sold-out variants.

The room loads Three.js separately. Static shelf fittings that share a geometry and material render together. Dragging updates the angle directly while buttons ease into position. The compass updates without rerendering the full React tree. Catalog refreshes run once a minute when visible with no open dialog, on return to the tab and after closing book details. The studio loads on demand, displays 20 lightweight illustrations at a time and adds no meshes to the reading room.
