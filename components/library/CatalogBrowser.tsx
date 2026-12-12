"use client";
import { LanguageSwitch, useLanguage } from "@/components/Language";
import { useEffect, useRef, useState } from "react";
import BookCover from "@/components/BookCover";

import type { Book } from "@/lib/types";
export default function CatalogBrowser({
  books,
  onSelect,
  onClose,
  onShop,
}: {
  books: Book[];
  onShop: () => void;
  onSelect: (book: Book) => void;
  onClose: () => void;
}) {
  const { ar, titleOf, money, t } = useLanguage();

  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Book[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!query.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/books?q=" + encodeURIComponent(query.trim()), {
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        setResults((await response.json()).books);
        setError(false);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  const visible = query.trim() ? results : books;
  return (
    <dialog
      className="catalog-dialog"
      ref={dialog}
      aria-labelledby="catalog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <header>
        <div>
          <p className="eyebrow">{t("ON THE SHELVES")}</p>
          <h2 id="catalog-title">{query.trim() ? t("Search results") : t("Available titles")}</h2>
        </div>
        <LanguageSwitch />
        <button
          className="dialog-close"
          aria-label={t("Close catalog")}
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
      </header>
      <div className="book-search">
        <input
          type="search"
          aria-label={t("Search books")}
          placeholder={t("Title, author, genre or ISBN")}
          value={query}
          maxLength={180}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button onClick={onShop}>{t("Stationery")}</button>
      </div>
      <div className="catalog-titles">
        {visible.map((book) => (
          <button
            className="catalog-title"
            key={book.id}
            aria-label={(ar ? "عرض " : "View ") + titleOf(book.title)}
            onClick={() => onSelect(book)}
          >
            <BookCover title={book.title} bookId={book.id} />
            <span>
              <strong>
                {titleOf(book.title)}
                {ar && titleOf(book.title) !== book.title && (
                  <small className="original" dir="auto">
                    {book.title}
                  </small>
                )}
              </strong>
              <small>{book.authors.join(", ") || t("Author not recorded")}</small>
              <span>{book.available_count ? money(book.price) : t("Unavailable")}</span>
            </span>
            <span aria-hidden="true">＋</span>
          </button>
        ))}
      </div>
      {!visible.length && (
        <p role="status">{error ? t("Search unavailable. Try again.") : t("No matching books.")}</p>
      )}
    </dialog>
  );
}
