"use client";
import { LanguageSwitch, useLanguage } from "@/components/Language";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import BookCover from "@/components/BookCover";

import type { Book } from "@/lib/types";
import { returnEstimate } from "@/lib/book-availability";
export default function BookDetails({ initialBook, onClose }: { initialBook: Book; onClose: () => void }) {
  const { ar, titleOf, money, t, problem } = useLanguage();

  const dialog = useRef<HTMLDialogElement>(null);
  const [book, setBook] = useState(initialBook);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    const controller = new AbortController();
    fetch(`/api/books/${initialBook.id}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setBook(data.book);
        setLoading(false);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setError(error.message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [initialBook.id]);
  const available = !loading && !error && book.available_count > 0;
  return (
    <dialog
      ref={dialog}
      className="book-dialog"
      aria-labelledby="book-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <div className="book-dialog-inner">
        <LanguageSwitch />
        <button
          className="dialog-close"
          aria-label={t("Close book details")}
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
        <div className="book-dialog-cover">
          <BookCover title={book.title} bookId={book.id} />
          <span>{t("THE LIBRARY COLLECTION")}</span>
        </div>
        <div className="book-dialog-content">
          <p className="eyebrow">{(book.genre && t(book.genre)) || t("GENERAL READING")}</p>
          <h2 id="book-dialog-title">
            {titleOf(book.title)}
            {ar && titleOf(book.title) !== book.title && (
              <small className="original" dir="auto">
                {book.title}
              </small>
            )}
          </h2>
          <p className="book-dialog-author">{book.authors.join(" & ") || t("Author not recorded")}</p>
          <p className="book-dialog-description">
            {(book.description && t(book.description)) ||
              t("No description has been recorded for this title.")}
          </p>
          <dl className="book-dialog-facts">
            {available && (
              <>
                <dt>{t("Shelf")}</dt>
                <dd>
                  {[
                    ...new Set(
                      book.copies
                        .filter((c) => c.status === "available")
                        .map((c) =>
                          ar
                            ? `صف ${c.row_number}، عمود ${c.column_number}`
                            : `Row ${c.row_number}, column ${c.column_number}`,
                        ),
                    ),
                  ].join(" · ")}
                </dd>
              </>
            )}
            <dt>{t("Publisher")}</dt>
            <dd>{book.publisher || t("Not recorded")}</dd>
            <dt>{t("Genre")}</dt>
            <dd>{(book.genre && t(book.genre)) || t("Not recorded")}</dd>
            <dt>{t("Availability")}</dt>
            <dd>
              {loading
                ? t("Checking availability…")
                : ar
                  ? `النسخ المتاحة ${book.available_count}`
                  : `${book.available_count} ${book.available_count === 1 ? "copy" : "copies"} available`}
            </dd>
            {book.page_count && (
              <>
                <dt>{t("Pages")}</dt>
                <dd>{book.page_count}</dd>
              </>
            )}
          </dl>
          {error && (
            <p className="checkout-error" role="alert">
              {problem(error)}
            </p>
          )}
          {!loading && !book.available_count && book.next_return_date && (
            <p className="book-dialog-description">{returnEstimate(book.next_return_date, ar)}</p>
          )}
          <div className="book-dialog-price">
            <strong>{money(book.price)}</strong>
            <span>
              {book.is_borrowable ? t("Borrow free for up to three days") : t("Not available for loan")}
            </span>
          </div>
          <div className="book-dialog-actions">
            {available && book.is_borrowable ? (
              <Link className="book-borrow" href={`/checkout/${book.id}?type=borrowing`}>
                {t("Borrow")}
              </Link>
            ) : (
              <button className="book-borrow" disabled>
                {t("Borrow")}
              </button>
            )}
            {available && book.is_sellable ? (
              <Link className="book-buy" href={`/checkout/${book.id}?type=purchase`}>
                {t("Buy ·")} {money(book.price)}
              </Link>
            ) : (
              <button className="book-buy" disabled>
                {t("Buy ·")} {money(book.price)}
              </button>
            )}
          </div>
          <small>{t("Choose your borrowing dates or complete a simulated purchase at checkout.")}</small>
        </div>
      </div>
    </dialog>
  );
}
