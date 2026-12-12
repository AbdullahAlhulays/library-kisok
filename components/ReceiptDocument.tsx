"use client";
import { useLanguage } from "@/components/Language";
import ProductArt from "./ProductArt";
import { paymentMethods, type Receipt } from "@/lib/checkout-types";
import LibraryBrand from "./LibraryBrand";
import BookCover from "./BookCover";
export default function ReceiptDocument({ receipt, qr }: { receipt: Receipt; qr: string }) {
  const { ar, titleOf, money, t } = useLanguage();

  const purchase = receipt.type === "purchase";
  return (
    <article className="receipt-document">
      <header className="receipt-top">
        <LibraryBrand linked={false} />
        <span className="receipt-confirmed">
          {receipt.status === "cancelled" ? t("Cancelled") : t("Confirmed")}
        </span>
      </header>
      <p className="eyebrow">{purchase ? t("CLIENT PURCHASE INVOICE") : t("BORROWING RECEIPT")}</p>
      <h1>
        {purchase
          ? receipt.product_name
            ? t("Your purchase is confirmed.")
            : t("Your book is confirmed.")
          : receipt.status === "reserved"
            ? t("Your reservation is confirmed.")
            : t("Your borrowing is confirmed.")}
      </h1>
      <dl className="checkout-facts">
        <dt>{t("Reference")}</dt>
        <dd className="receipt-reference">{receipt.reference}</dd>
        <dt>{t("Transaction date")}</dt>
        <dd>
          {new Date(receipt.created_at).toLocaleString(ar ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", {
            timeZone: "Asia/Riyadh",
            dateStyle: "medium",
            timeStyle: "short",
          })}{" "}
          {t("(Riyadh)")}
        </dd>
        <dt>{t("Transaction type")}</dt>
        <dd>{purchase ? t("Purchase") : t("Borrowing")}</dd>
      </dl>
      <section className="receipt-client">
        <h2>{t("Client information")}</h2>
        <p>
          {receipt.client.full_name}
          <br />
          {receipt.client.email}
          <br />
          <bdi dir="ltr">{receipt.client.phone}</bdi>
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
          <h2>
            {(ar && receipt.product_name_ar) || receipt.product_name || titleOf(receipt.client.book_title!)}
          </h2>
          <p>
            {receipt.product_name
              ? `${receipt.quantity} × ${money(receipt.unit_price!)}`
              : t("One physical copy")}
          </p>
          <p>{purchase ? money(receipt.total) : t("Free borrowing")}</p>
        </div>
      </div>
      {purchase ? (
        <dl className="checkout-facts">
          <dt>{t("Payment method")}</dt>
          <dd>
            {receipt.payment_method ? t(paymentMethods[receipt.payment_method]) : t("Not recorded")}{" "}
            {t("(simulated)")}
          </dd>
          <dt>{t("Payment status")}</dt>
          <dd>{t("Simulated payment confirmed")}</dd>
        </dl>
      ) : (
        <dl className="checkout-facts">
          <dt>{t("Borrowing date")}</dt>
          <dd>{receipt.borrow_date}</dd>
          <dt>{t("Return date")}</dt>
          <dd>{receipt.due_date}</dd>
          <dt>{t("Status")}</dt>
          <dd>{t(receipt.status)}</dd>
        </dl>
      )}
      <div className="checkout-total">
        <span>{t("Total")}</span>
        <strong>{money(receipt.total)}</strong>
      </div>
      <footer className="receipt-footer">
        {/* Generated locally: the QR payload is the reference alone. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} width="150" height="150" alt={t("QR code containing the transaction reference")} />
        <div>
          <strong>{t("Thank you for visiting Folio Dune.")}</strong>
          <p>
            {purchase
              ? t("Demonstration purchase only. No money was charged.")
              : t("Borrowing is free. Please return your book on the selected return date.")}
          </p>
          <small>{t("The QR code contains only your transaction reference.")}</small>
        </div>
      </footer>
    </article>
  );
}
