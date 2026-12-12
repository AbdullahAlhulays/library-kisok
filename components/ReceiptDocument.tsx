import ProductArt from "./ProductArt";
import { money, paymentMethods, type Receipt } from "@/lib/checkout-types";
import LibraryBrand from "./LibraryBrand";
import BookCover from "./BookCover";
export default function ReceiptDocument({ receipt, qr }: { receipt: Receipt; qr: string }) {
  const purchase = receipt.type === "purchase";
  return (
    <article className="receipt-document">
      <header className="receipt-top">
        <LibraryBrand linked={false} />
        <span className="receipt-confirmed">
          {receipt.status === "cancelled" ? "Cancelled" : "Confirmed"}
        </span>
      </header>
      <p className="eyebrow">{purchase ? "CLIENT PURCHASE INVOICE" : "BORROWING RECEIPT"}</p>
      <h1>
        {purchase
          ? receipt.product_name
            ? "Your purchase is confirmed."
            : "Your book is confirmed."
          : receipt.status === "reserved"
            ? "Your reservation is confirmed."
            : "Your borrowing is confirmed."}
      </h1>
      <dl className="checkout-facts">
        <dt>Reference</dt>
        <dd className="receipt-reference">{receipt.reference}</dd>
        <dt>Transaction date</dt>
        <dd>
          {new Date(receipt.created_at).toLocaleString("en-GB", {
            timeZone: "Asia/Riyadh",
            dateStyle: "medium",
            timeStyle: "short",
          })}{" "}
          (Riyadh)
        </dd>
        <dt>Transaction type</dt>
        <dd>{purchase ? "Purchase" : "Borrowing"}</dd>
      </dl>
      <section className="receipt-client">
        <h2>Client information</h2>
        <p>
          {receipt.client.full_name}
          <br />
          {receipt.client.email}
          <br />
          {receipt.client.phone}
          <br />
          <span className="receipt-address">{receipt.client.address}</span>
        </p>
      </section>
      <div className="checkout-book receipt-book">
        {receipt.product_name ? (
          <ProductArt name={receipt.product_name} />
        ) : (
          <BookCover title={receipt.client.book_title!} />
        )}
        <div>
          <h2>{receipt.product_name ?? receipt.client.book_title}</h2>
          <p>
            {receipt.product_name
              ? `${receipt.quantity} × ${money(receipt.unit_price!)}`
              : "One physical copy"}
          </p>
          <p>{purchase ? money(receipt.total) : "Free borrowing"}</p>
        </div>
      </div>
      {purchase ? (
        <dl className="checkout-facts">
          <dt>Payment method</dt>
          <dd>
            {receipt.payment_method ? paymentMethods[receipt.payment_method] : "Not recorded"} (simulated)
          </dd>
          <dt>Payment status</dt>
          <dd>Simulated payment confirmed</dd>
        </dl>
      ) : (
        <dl className="checkout-facts">
          <dt>Borrowing date</dt>
          <dd>{receipt.borrow_date}</dd>
          <dt>Return date</dt>
          <dd>{receipt.due_date}</dd>
          <dt>Status</dt>
          <dd>{receipt.status}</dd>
        </dl>
      )}
      <div className="checkout-total">
        <span>Total</span>
        <strong>{money(receipt.total)}</strong>
      </div>
      <footer className="receipt-footer">
        {/* Generated locally: the QR payload is the reference alone. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} width="150" height="150" alt="QR code containing the transaction reference" />
        <div>
          <strong>Thank you for visiting Folio Dune.</strong>
          <p>
            {purchase
              ? "Demonstration purchase only. No money was charged."
              : "Borrowing is free. Please return your book on the selected return date."}
          </p>
          <small>The QR code contains only your transaction reference.</small>
        </div>
      </footer>
    </article>
  );
}
