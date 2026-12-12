import type { Book } from "@/lib/types";
import Link from "next/link";
import { returnEstimate } from "@/lib/book-availability";
export default function BookCard({
  book,
  index,
  onSelect,
  disabled,
}: {
  book: Book;
  index?: number;
  onSelect: () => void;
  disabled: boolean;
}) {
  const locations = [
    ...new Set(
      book.copies
        .filter((c) => c.status === "available")
        .map((c) => `Row ${c.row_number} · Column ${c.column_number}`),
    ),
  ];
  return (
    <article className="book-card">
      <div className="book-top">
        <span className="eyebrow">
          {index === undefined ? "BOOK DETAILS" : `RESULT ${index + 1}`}
        </span>
        <span
          className={`availability ${book.available_count ? "" : "unavailable"}`}
        >
          {book.available_count
            ? `${book.available_count} available`
            : "Unavailable"}
        </span>
      </div>
      <h3>{book.title}</h3>
      {!book.available_count && book.next_return_date && <p className="book-return-estimate">{returnEstimate(book.next_return_date)}</p>}
      <p>{book.authors.join(", ") || "Author not recorded"}</p>
      {book.genre && <p>{book.genre}</p>}
      <p className="book-location">
        {locations.join("; ") || "No available copies"}
      </p>
      <details className="book-details">
        <summary>Book details</summary>
        {book.description && <p>{book.description}</p>}
        <dl>
          <dt>Publisher</dt>
          <dd>{book.publisher ?? "Not recorded"}</dd>
          <dt>ISBN</dt>
          <dd>{book.isbn ?? "Not recorded"}</dd>
          {book.publication_year && (
            <>
              <dt>Published</dt>
              <dd>{book.publication_year}</dd>
            </>
          )}
          {book.page_count && (
            <>
              <dt>Pages</dt>
              <dd>{book.page_count}</dd>
            </>
          )}
        </dl>
      </details>
      <button className="secondary" disabled={disabled} onClick={onSelect}>
        Select book
      </button>
      {book.available_count > 0 && <div className="book-checkout-actions">
        {book.is_sellable && <Link href={`/checkout/${book.id}?type=purchase`}>Buy · {Number(book.price).toFixed(2)} SAR</Link>}
        {book.is_borrowable && <Link href={`/checkout/${book.id}?type=borrowing`}>Borrow</Link>}
      </div>}
    </article>
  );
}
