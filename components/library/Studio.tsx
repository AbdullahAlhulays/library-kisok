"use client";
import { LanguageSwitch, useLanguage } from "@/components/Language";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Product } from "@/lib/types";

import { normalize, supplies, productPattern } from "@/lib/search-language";
import ProductArt from "../ProductArt";

export default function Studio({ onClose }: { onClose: () => void }) {
  const { ar, money, locationOf, t } = useLanguage();

  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Product[]>([]);
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(20);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<Product>();
  const [quantity, setQuantity] = useState(1);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    dialog.current?.showModal();
    const controller = new AbortController();
    async function load() {
      const products: Product[] = [];
      for (;;) {
        const response = await fetch("/api/products?offset=" + products.length, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw Error();
        const page = await response.json();
        products.push(...page.products);
        if (page.products.length < 250) break;
      }
      // Lead with a varied display. Keep every variant reachable on its shelf.
      const featured = [
        "Nova Scientific Calculator",
        "Atlas A5 Notebook",
        "Campus Pencil Case",
        "Tide Gel Pen",
        "Prism Colored Pencils 24",
        "Oasis Watercolour Set",
        "Palm A5 Notebook",
        "Geometry Compass",
        "Glow Highlighter",
        "School Scissors",
        "Snap A4 Folder",
        "Clip Mini Stapler",
        "Cloud White Eraser",
        "Charcoal Drawing Kit",
        "Bright A4 Printer Paper",
        "Clip Reading Light",
      ];
      const display = featured
        .map((name) => products.find((p) => p.family === name))
        .filter((p): p is Product => !!p);
      setItems([...display, ...products.filter((p) => !display.includes(p))]);
      setError(false);
    }
    load()
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setPending(false);
      });
    return () => controller.abort();
  }, [retry]);
  const words = normalize(query).split(/\s+/);
  const intent = supplies(normalize(query));
  const pattern = intent?.query && productPattern(intent.query);
  const productType = pattern ? new RegExp(pattern, "i") : undefined;
  const matches = items.filter((item) => {
    if (category && category !== item.category) return false;
    if (!query.trim()) return true;
    const haystack = normalize(
      [
        item.name,
        item.category,
        t(item.category),
        item.location,
        item.name_ar,
        item.description,
        item.description_ar,
      ].join(" "),
    );
    if (
      productType &&
      !productType.test(item.name) &&
      normalize(item.name_ar ?? "") !== normalize(query) &&
      normalize(item.name) !== normalize(query)
    )
      return false;
    if (words.every((word) => haystack.includes(word))) return true;
    if (!intent?.query || (!/[؀-ۿ]/.test(query) && words.length > 1 && !intent.shade && !intent.size))
      return false;
    return (
      (productType?.test(item.name) ?? item.name.toLowerCase().includes(intent.query)) &&
      (!intent.shade || item.shade === intent.shade) &&
      (!intent.size || item.name.toLowerCase().includes(intent.size))
    );
  });
  const variants = selected?.family ? items.filter((p) => p.family === selected.family && p.shade) : [];
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="studio-title" className="studio catalog-dialog">
      <header>
        <div>
          <p className="eyebrow">{t("FOLIO DUNE · SUPPLIES")}</p>
          <h2 id="studio-title">{t("Stationery studio")}</h2>
        </div>
        <LanguageSwitch />
        <button
          className="dialog-close"
          aria-label={t("Close stationery")}
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
      </header>
      {selected ? (
        <div className="studio-detail">
          <button className="secondary" onClick={() => setSelected(undefined)}>
            {t("← Back to shelves")}
          </button>
          <div>
            <ProductArt name={selected.name} />
            <section>
              <p className="eyebrow">
                {t(selected.category)} · <bdi>{locationOf(selected.location)}</bdi>
              </p>
              <h3>{(ar && selected.name_ar) || selected.name}</h3>
              {variants.length > 1 && (
                <div className="variants">
                  {variants.map((p) => (
                    <button
                      key={p.id}
                      aria-pressed={selected.id === p.id}
                      onClick={() => {
                        setSelected(p);
                        setQuantity(1);
                      }}
                    >
                      {t(p.shade!)}
                    </button>
                  ))}
                </div>
              )}
              <p>{(ar && selected.description_ar) || selected.description}</p>
              <strong>
                {money(selected.price)} ·{" "}
                {selected.stock
                  ? ar
                    ? "المتاح " + selected.stock
                    : selected.stock + " in stock"
                  : t("Out of stock")}
              </strong>
              {selected.stock > 0 && (
                <>
                  <label>
                    {t("Quantity")}
                    <select value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
                      {Array.from({ length: Math.min(99, selected.stock) }, (_, i) => (
                        <option key={i}>{i + 1}</option>
                      ))}
                    </select>
                  </label>
                  <Link
                    className="checkout-button"
                    href={`/checkout/${selected.id}?type=purchase&item=product&quantity=${quantity}`}
                  >
                    {t("Buy ·")} {money(String(quantity * Number(selected.price)))}
                  </Link>
                  <small>{t("Simulated payment · No money will be charged")}</small>
                </>
              )}
            </section>
          </div>
        </div>
      ) : (
        <>
          <div className="studio-search">
            <input
              aria-label={t("Search stationery")}
              type="search"
              placeholder={t("Search stationery or location")}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShown(20);
              }}
            />
            <div>
              {["", ...new Set(items.map((item) => item.category))].map((c) => (
                <button
                  key={c}
                  aria-pressed={category === c}
                  onClick={() => {
                    setCategory(c);
                    setShown(20);
                  }}
                >
                  {t(c) || t("All")}
                </button>
              ))}
            </div>
          </div>
          {pending ? (
            <p role="status">{t("Opening the studio…")}</p>
          ) : error ? (
            <button onClick={() => setRetry((r) => r + 1)}>{t("Reload supplies")}</button>
          ) : !matches.length ? (
            <p role="status">{t("No products match these filters.")}</p>
          ) : (
            <>
              <p className="range" role="status">
                {ar ? "عدد المنتجات" : "Products"} · {matches.length}
              </p>
              <div className="studio-shelves">
                {matches.slice(0, shown).map((item) => (
                  <button
                    key={item.id}
                    className="studio-item"
                    onClick={() => {
                      setSelected(item);
                      setQuantity(1);
                      dialog.current?.scrollTo(0, 0);
                    }}
                  >
                    <ProductArt name={item.name} />
                    <strong>{(ar && item.name_ar) || item.name}</strong>
                    <small>{item.stock ? money(item.price) : t("Out of stock")}</small>
                  </button>
                ))}
              </div>
              {shown < matches.length && (
                <button className="show-more" onClick={() => setShown((n) => n + 20)}>
                  {t("Show more")}
                </button>
              )}
            </>
          )}
        </>
      )}
    </dialog>
  );
}
