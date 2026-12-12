"use client";
import { useLanguage } from "@/components/Language";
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
  const { ar, titleOf, t } = useLanguage();

  const locations = [
    ...new Set(
      book.copies
        .filter((c) => c.status === "available")
        .map((c) =>
          ar
            ? `صف ${c.row_number}، عمود ${c.column_number}`
            : `Row ${c.row_number} · Column ${c.column_number}`,
        ),
    ),
  ];
  return (
    <article className="book-card">
      <div className="book-top">
        <span className="eyebrow">
          {index === undefined ? t("BOOK DETAILS") : ar ? `النتيجة ${index + 1}` : `RESULT ${index + 1}`}
        </span>
        <span className={`availability ${book.available_count ? "" : "unavailable"}`}>
          {book.available_count
            ? ar
              ? `النسخ المتاحة ${book.available_count}`
              : `${book.available_count} available`
            : t("Unavailable")}
        </span>
      </div>
      <h3>
        {titleOf(book.title)}
        {ar && titleOf(book.title) !== book.title && (
          <small className="original" dir="auto">
            {book.title}
          </small>
        )}
      </h3>
      {!book.available_count && book.next_return_date && (
        <p className="book-return-estimate">{returnEstimate(book.next_return_date, ar)}</p>
      )}
      <p>{book.authors.join(", ") || t("Author not recorded")}</p>
      {book.genre && <p>{t(book.genre)}</p>}
      <p className="book-location">{locations.join("; ") || t("No available copies")}</p>
      <details className="book-details">
        <summary>{t("Book details")}</summary>
        {book.description && <p>{t(book.description)}</p>}
        <dl>
          <dt>{t("Publisher")}</dt>
          <dd>{book.publisher ?? t("Not recorded")}</dd>
          <dt>{t("ISBN")}</dt>
          <dd>{book.isbn ?? t("Not recorded")}</dd>
          {book.publication_year && (
            <>
              <dt>{t("Published")}</dt>
              <dd>{book.publication_year}</dd>
            </>
          )}
          {book.page_count && (
            <>
              <dt>{t("Pages")}</dt>
              <dd>{book.page_count}</dd>
            </>
          )}
        </dl>
      </details>
      <button className="secondary" disabled={disabled} onClick={onSelect}>
        {t("Select book")}
      </button>
      {book.available_count > 0 && (
        <div className="book-checkout-actions">
          {book.is_sellable && (
            <Link href={`/checkout/${book.id}?type=purchase`}>
              {t("Buy ·")} {Number(book.price).toFixed(2)} {t("SAR")}
            </Link>
          )}
          {book.is_borrowable && <Link href={`/checkout/${book.id}?type=borrowing`}>{t("Borrow")}</Link>}
        </div>
      )}
    </article>
  );
}
