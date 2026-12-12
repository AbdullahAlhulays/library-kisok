"use client";
import { useEffect, useRef } from "react";
import BookCover from "@/components/BookCover";
import { money } from "@/lib/checkout-types";
import type { Book } from "@/lib/types";
export default function CatalogBrowser({ books, onSelect, onClose }: { books: Book[]; onSelect: (id: number) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog className="catalog-dialog" ref={dialog} aria-labelledby="catalog-title" onClose={onClose} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
    <header><div><p className="eyebrow">ON THE SHELVES</p><h2 id="catalog-title">Available titles</h2></div><button className="dialog-close" aria-label="Close catalog" onClick={() => dialog.current?.close()}>×</button></header>
    <div className="catalog-titles">{books.map(book => <button className="catalog-title" key={book.id} aria-label={`View ${book.title}`} onClick={() => onSelect(book.id)}>
      <BookCover title={book.title} bookId={book.id} /><span><strong>{book.title}</strong><small>{book.authors.join(", ") || "Author not recorded"}</small><span>{money(book.price)}</span></span><span aria-hidden="true">＋</span>
    </button>)}</div>
    {!books.length && <p>No physical copies are currently available. Ask the library assistant for help.</p>}
  </dialog>;
}
