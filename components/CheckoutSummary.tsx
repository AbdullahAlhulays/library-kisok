"use client";
import { useLanguage } from "@/components/Language";
import type { Product } from "@/lib/types";
import ProductArt from "./ProductArt";
import BookCover from "./BookCover";
import { type CheckoutType } from "@/lib/checkout-types";
export default function CheckoutSummary({
  product,
  quantity = 1,
  title,
  price,
  type,
  borrowDate,
  dueDate,
}: {
  product?: Product;
  quantity?: number;
  title: string;
  price: string;
  type: CheckoutType;
  borrowDate?: string;
  dueDate?: string;
}) {
  const { ar, titleOf, money, locationOf, t } = useLanguage();

  return (
    <aside className="checkout-summary">
      <h2>{type === "purchase" ? t("Order summary") : t("Borrowing summary")}</h2>
      <div className="checkout-book">
        {product ? <ProductArt name={title} /> : <BookCover title={title} />}
        <div>
          <h3>{(ar && product?.name_ar) || titleOf(title)}</h3>
          <p>{type === "purchase" ? money(price) : t("Free borrowing")}</p>
          <p className="checkout-muted">
            {product
              ? `${quantity} × ${(ar && product.name_ar) || product.name} · ${locationOf(product.location)}`
              : t("One physical copy")}
          </p>
        </div>
      </div>
      {type === "borrowing" && (
        <dl className="checkout-facts">
          <dt>{t("Borrowing date")}</dt>
          <dd>{borrowDate}</dd>
          <dt>{t("Return date")}</dt>
          <dd>{dueDate}</dd>
        </dl>
      )}
      <div className="checkout-total">
        <span>{t("Total")}</span>
        <strong>{money(type === "purchase" ? String(Number(price) * quantity) : "0")}</strong>
      </div>
    </aside>
  );
}
