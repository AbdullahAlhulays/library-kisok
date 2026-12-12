# Folio Dune | Library & Stationery

Folio Dune is a fictional self-service library built for a freelance portfolio. Visitors explore an interactive reading room, ask questions in Arabic or English and buy stationery from illustrated shelves. Staff manage lending and retail stock in one place. Checkout uses real PostgreSQL transactions and simulated payments.

![The reading room](docs/kiosk.png)

## Three minutes with a client

**0:00–0:35 · Explore the shelves**

Drag the room, select a title and point out its physical location. Show **Find a book** as an alternative to the 3D view. Explain how separate copies of the same title can be on loan, sold or ready to borrow.

**0:35–1:15 · Ask the assistant**

Ask “Find books about Python” and “Who wrote the second one?” Start a new chat and try “أبي قلم ومسطرة بأقل من ١٠ ريال”. Show the two items, locations and total. Prices and stock come from the current catalog. Mention that the demo uses offline search. The combined price is a recommendation. Checkout handles one type of item at a time.

**1:15–2:10 · Complete a purchase**

Choose **Stationery**, search for **Palm A5 Notebook**, select two and show the total. Use a fictional name, phone, email and address. Select **Mada** and confirm the simulation. Show the QR reference. Choose **Return to Library** and explain that the visit has ended. A real payment gateway is outside this demonstration.

**2:10–3:00 · Verify the result**

In a separate staff browser, open **Products** and **Product Sales**. Show the lower stock count and the recorded price. If the price changes tomorrow the old sale retains its original amount. Explain the last-unit concurrency test. Five checkouts competed, one succeeded and four received a conflict. Sign out.

## Screenshots

| Find and choose | Confirm and manage |
| --- | --- |
| [Book details](docs/book.png) | [Checkout form](docs/checkout.png) |
| [Stationery shelves](docs/studio.png) | [Payment simulation](docs/payment.png) |
| [Product and quantity](docs/product.png) | [Receipt with fictional visitor details](docs/receipt.png) |
| [Arabic conversation](docs/assistant.png) | [Inventory desk](docs/dashboard.png) |
| [Mobile library](docs/mobile.png) | [Mobile stationery](docs/studio-mobile.png) |

[Installation and architecture](README.md) · [Data model and workflows](PROJECT_EXPLAINED.md) · [Verification and scope](VERIFICATION.md)

Use the private repository for source access. For a client meeting, screen-share the app or show the screenshots. The dashboard fixture includes an extra item created by a test. Available titles and quantities vary after transactions.
