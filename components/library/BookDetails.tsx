"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import BookCover from "@/components/BookCover";
import { money } from "@/lib/checkout-types";
import type { Book } from "@/lib/types";
import { returnEstimate } from "@/lib/book-availability";
export default function BookDetails({ initialBook, onClose }: { initialBook: Book; onClose: () => void }) {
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
        <button
          className="dialog-close"
          aria-label="Close book details"
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
        <div className="book-dialog-cover">
          <BookCover title={book.title} bookId={book.id} />
          <span>THE LIBRARY COLLECTION</span>
        </div>
        <div className="book-dialog-content">
          <p className="eyebrow">{book.genre || "GENERAL READING"}</p>
          <h2 id="book-dialog-title">{book.title}</h2>
          <p className="book-dialog-author">{book.authors.join(" & ") || "Author not recorded"}</p>
          <p className="book-dialog-description">
            {book.description || "No description has been recorded for this title."}
          </p>
          <dl className="book-dialog-facts">
            {available && (
              <>
                <dt>Shelf</dt>
                <dd>
                  {[
                    ...new Set(
                      book.copies
                        .filter((c) => c.status === "available")
                        .map((c) => `Row ${c.row_number}, column ${c.column_number}`),
                    ),
                  ].join(" · ")}
                </dd>
              </>
            )}
            <dt>Publisher</dt>
            <dd>{book.publisher || "Not recorded"}</dd>
            <dt>Genre</dt>
            <dd>{book.genre || "Not recorded"}</dd>
            <dt>Availability</dt>
            <dd>
              {loading
                ? "Checking availability…"
                : `${book.available_count} ${book.available_count === 1 ? "copy" : "copies"} available`}
            </dd>
            {book.page_count && (
              <>
                <dt>Pages</dt>
                <dd>{book.page_count}</dd>
              </>
            )}
          </dl>
          {error && (
            <p className="checkout-error" role="alert">
              {error}
            </p>
          )}
          {!loading && !book.available_count && book.next_return_date && (
            <p className="book-dialog-description">{returnEstimate(book.next_return_date)}</p>
          )}
          <div className="book-dialog-price">
            <strong>{money(book.price)}</strong>
            <span>
              {book.is_borrowable ? "Borrow free for up to three days" : "Not available for loan"}
            </span>
          </div>
          <div className="book-dialog-actions">
            {available && book.is_borrowable ? (
              <Link className="book-borrow" href={`/checkout/${book.id}?type=borrowing`}>
                Borrow
              </Link>
            ) : (
              <button className="book-borrow" disabled>
                Borrow
              </button>
            )}
            {available && book.is_sellable ? (
              <Link className="book-buy" href={`/checkout/${book.id}?type=purchase`}>
                Buy · {money(book.price)}
              </Link>
            ) : (
              <button className="book-buy" disabled>
                Buy · {money(book.price)}
              </button>
            )}
          </div>
          <small>Choose your borrowing dates or complete a simulated purchase at checkout.</small>
        </div>
      </div>
    </dialog>
  );
}
