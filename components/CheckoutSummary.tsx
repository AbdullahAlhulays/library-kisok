import BookCover from "./BookCover";
import { money, type CheckoutType } from "@/lib/checkout-types";
export default function CheckoutSummary({ title, price, type, borrowDate, dueDate }: {
  title: string; price: string; type: CheckoutType; borrowDate?: string; dueDate?: string;
}) {
  return <aside className="checkout-summary">
    <h2>{type === "purchase" ? "Order summary" : "Borrowing summary"}</h2>
    <div className="checkout-book"><BookCover title={title} /><div><h3>{title}</h3><p>{type === "purchase" ? money(price) : "Free borrowing"}</p><p className="checkout-muted">One physical copy</p></div></div>
    {type === "borrowing" && <dl className="checkout-facts"><dt>Borrowing date</dt><dd>{borrowDate}</dd><dt>Return date</dt><dd>{dueDate}</dd></dl>}
    <div className="checkout-total"><span>Total</span><strong>{money(type === "purchase" ? price : "0")}</strong></div>
  </aside>;
}
