"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Product } from "@/lib/types";
import { money } from "@/lib/checkout-types";
import ProductArt from "../ProductArt";

export default function Studio({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Product[]>([]);
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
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
        if (page.products.length < 50) break;
      }
      setItems(products);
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
  const matches = items.filter(
    (item) =>
      (!category || item.category === category) &&
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((word) =>
          [item.name, item.category, item.location, item.description]
            .join(" ")
            .toLowerCase()
            .includes(word),
        ),
  );
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="studio-title" className="studio catalog-dialog">
      <header>
        <div>
          <p className="eyebrow">FOLIO DUNE · SUPPLIES</p>
          <h2 id="studio-title">Stationery studio</h2>
        </div>
        <button
          className="dialog-close"
          aria-label="Close stationery"
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
      </header>
      {selected ? (
        <div className="studio-detail">
          <button className="secondary" onClick={() => setSelected(undefined)}>
            ← Back to shelves
          </button>
          <div>
            <ProductArt name={selected.name} />
            <section>
              <p className="eyebrow">
                {selected.category} · {selected.location}
              </p>
              <h3>{selected.name}</h3>
              <p>{selected.description}</p>
              <strong>
                {money(selected.price)} · {selected.stock ? selected.stock + " in stock" : "Out of stock"}
              </strong>
              {selected.stock > 0 && (
                <>
                  <label>
                    Quantity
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
                    Buy · {money(String(quantity * Number(selected.price)))}
                  </Link>
                  <small>Simulated payment · No money will be charged</small>
                </>
              )}
            </section>
          </div>
        </div>
      ) : (
        <>
          <div className="studio-search">
            <input
              aria-label="Search stationery"
              type="search"
              placeholder="Search stationery or location"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div>
              {["", ...new Set(items.map((item) => item.category))].map((c) => (
                <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>
                  {c || "All"}
                </button>
              ))}
            </div>
          </div>
          {pending ? (
            <p role="status">Opening the studio…</p>
          ) : error ? (
            <button onClick={() => setRetry((r) => r + 1)}>Reload supplies</button>
          ) : !matches.length ? (
            <p role="status">No products match these filters.</p>
          ) : (
            <div className="studio-shelves">
              {matches.map((item) => (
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
                  <strong>{item.name}</strong>
                  <small>{item.stock ? money(item.price) : "Out of stock"}</small>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
