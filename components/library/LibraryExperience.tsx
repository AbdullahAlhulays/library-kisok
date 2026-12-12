"use client";
import { LanguageSwitch, useLanguage } from "@/components/Language";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { EndVisit } from "../KioskSession";
import Link from "next/link";
import LibraryBrand from "@/components/LibraryBrand";
import type { Book } from "@/lib/types";
import LibraryScene, { type LibrarySceneHandle } from "./LibraryScene";
import BookDetails from "./BookDetails";
import CatalogBrowser from "./CatalogBrowser";
import ChatAssistant from "./ChatAssistant";
const Studio = dynamic(() => import("./Studio"));

export default function LibraryExperience() {
  const { ar, t, problem } = useLanguage();

  const [books, setBooks] = useState<Book[] | null>(null);
  const [error, setError] = useState("");
  const compass = useRef<HTMLSpanElement>(null);
  const setHeading = useCallback((heading: number) => {
    const node = compass.current;
    if (!node) return;
    node.dataset.heading = String(heading);
    node.querySelector("svg")!.style.transform = "rotate(" + -heading + "deg)";
    node.querySelector("span")!.textContent = String(heading).padStart(3, "0") + "°";
  }, []);
  const [selected, setSelected] = useState<Book | null>(null);
  const [studio, setStudio] = useState(false);
  const [browse, setBrowse] = useState(false);
  const scene = useRef<LibrarySceneHandle>(null);
  const catalog = useRef<Book[]>([]);
  const refresh = useCallback((signal?: AbortSignal) => {
    return fetch("/api/catalog", { cache: "no-store", signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        catalog.current = data.books;
        setBooks((previous) =>
          JSON.stringify(previous) === JSON.stringify(data.books) ? previous : data.books,
        );
        setError("");
      })
      .catch(() => {
        if (!signal?.aborted) setError("The catalog could not be refreshed. Please try again.");
      });
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    // Fetch Three.js alongside the catalog. LibraryScene handles failures and fallback.
    if (window.WebGL2RenderingContext) void import("@/lib/library-scene").catch(() => {});
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && !document.querySelector("dialog[open]"))
        void refresh(controller.signal);
    }, 60000);
    const visible = () => {
      if (document.visibilityState === "visible") void refresh(controller.signal);
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refresh]);
  const select = useCallback((id: number) => {
    const book = catalog.current.find((book) => book.id === id);
    if (book) {
      setBrowse(false);
      setSelected(book);
    }
  }, []);
  const fallback = useCallback(() => setBrowse(true), []);
  return (
    <main className="library-experience">
      {books && (
        <LibraryScene
          ref={scene}
          books={books}
          onSelect={select}
          onHeading={setHeading}
          onFallback={fallback}
        />
      )}
      {!books && (
        <div className="library-loading" role={error ? "alert" : "status"}>
          {!error && <span className="checkout-spinner" aria-hidden="true" />}
          <p>{problem(error) || t("Opening the reading room…")}</p>
          {error && (
            <button className="browse-titles" onClick={() => void refresh()}>
              {t("Try again")}
            </button>
          )}
        </div>
      )}
      <header className="library-header">
        <div>
          <LibraryBrand />
        </div>
        <nav className="departments" aria-label={t("Departments")}>
          <button onClick={() => setBrowse(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
            {t("Find a book")}
          </button>
          <button onClick={() => setStudio(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 20l1-5L17 3l4 4L9 19zM14 6l4 4M5 15l4 4" />
            </svg>
            {t("Stationery")}
          </button>
        </nav>
        <section className="session-actions">
          <LanguageSwitch />
          <EndVisit />
          <Link href="/login" className="staff-link">
            {t("Staff Login")}{" "}
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
              <rect x="4" y="8" width="12" height="9" rx="2" />
              <path d="M6.5 8V5.5a3.5 3.5 0 0 1 7 0V8" />
            </svg>
          </Link>
        </section>
      </header>
      {error && books && (
        <div className="library-notice" role="alert">
          {problem(error)}
          <button onClick={() => void refresh()}>{t("Try again")}</button>
        </div>
      )}
      {books?.length === 0 && (
        <div className="library-empty">
          <h2>{t("A little space for the next story.")}</h2>
          <p>
            {t("No physical copies are available right now. The shelves will update when books return.")}
          </p>
        </div>
      )}
      <footer className="library-footer">
        <div className="library-catalog-status">
          <button className="browse-titles" onClick={() => setBrowse(true)} disabled={!books}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
              <path d="M3 4h3v12H3zM8 3h3v13H8zM13 5l3-1 3 11-3 1z" />
            </svg>
            {t("Browse titles")}
          </button>
          <span>
            {books
              ? ar
                ? `على الرفوف ${books.length} عنوانًا`
                : `${books.length} ${books.length === 1 ? "title" : "titles"} on the shelves`
              : t("Connecting to the catalog")}
            <i aria-hidden="true" />
            {t("Live catalog")}
          </span>
        </div>
        <nav className="camera-navigation" aria-label={t("Camera controls")}>
          <div className="camera-buttons">
            <button aria-label={t("Look left")} onClick={() => scene.current?.turn(Math.PI / 6)}>
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d="m12 5-5 5 5 5" />
              </svg>
            </button>
            <span className="camera-heading" ref={compass} data-heading="0">
              <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <circle cx="16" cy="16" r="13.5" stroke="currentColor" strokeWidth="1" opacity=".3" />
                <path d="m16 5 4 11-4 11-4-11Z" stroke="currentColor" />
                <path d="m16 5 4 11h-8Z" fill="currentColor" />
              </svg>
              <span>000°</span>
            </span>
            <button aria-label={t("Look right")} onClick={() => scene.current?.turn(-Math.PI / 6)}>
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d="m8 5 5 5-5 5" />
              </svg>
            </button>
          </div>
        </nav>
      </footer>
      <ChatAssistant />
      {studio && <Studio onClose={() => setStudio(false)} />}
      {browse && (
        <CatalogBrowser
          books={books || []}
          onSelect={(book) => {
            setBrowse(false);
            setSelected(book);
          }}
          onShop={() => {
            setBrowse(false);
            setStudio(true);
          }}
          onClose={() => setBrowse(false)}
        />
      )}
      {selected && (
        <BookDetails
          key={selected.id}
          initialBook={selected}
          onClose={() => {
            setSelected(null);
            void refresh();
          }}
        />
      )}
    </main>
  );
}
