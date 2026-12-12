import type { Product } from "@/lib/types";
import ProductArt from "./ProductArt";
import BookCover from "./BookCover";
import { money, type CheckoutType } from "@/lib/checkout-types";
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
  return (
    <aside className="checkout-summary">
      <h2>{type === "purchase" ? "Order summary" : "Borrowing summary"}</h2>
      <div className="checkout-book">
        {product ? <ProductArt name={title} /> : <BookCover title={title} />}
        <div>
          <h3>{title}</h3>
          <p>{type === "purchase" ? money(price) : "Free borrowing"}</p>
          <p className="checkout-muted">
            {product ? `${quantity} × ${product.name} · ${product.location}` : "One physical copy"}
          </p>
        </div>
      </div>
      {type === "borrowing" && (
        <dl className="checkout-facts">
          <dt>Borrowing date</dt>
          <dd>{borrowDate}</dd>
          <dt>Return date</dt>
          <dd>{dueDate}</dd>
        </dl>
      )}
      <div className="checkout-total">
        <span>Total</span>
        <strong>{money(type === "purchase" ? String(Number(price) * quantity) : "0")}</strong>
      </div>
    </aside>
  );
}
