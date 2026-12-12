"use client";
import { useLanguage } from "@/components/Language";
import { useEffect, useRef, useState, type FormEvent } from "react";

import type { Product } from "@/lib/types";
import { calendarDate, paymentMethods, type CheckoutType, type ClientDetails } from "@/lib/checkout-types";
import ClientInformation from "./ClientInformation";
import CheckoutSummary from "./CheckoutSummary";
import ProcessingState from "./ProcessingState";

const emptyClient = { full_name: "", email: "", phone: "", address: "" };
export default function Checkout({
  book,
  type,
}: {
  book: { title: string; id: number; price: string; product?: Product; quantity?: number };
  type: CheckoutType;
}) {
  const { t, problem } = useLanguage();

  const [client, setClient] = useState<ClientDetails>(emptyClient);
  const [step, setStep] = useState<"details" | "payment">("details");
  const [method, setMethod] = useState("");
  const [borrowDate, setBorrowDate] = useState(calendarDate());
  const [dueDate, setDueDate] = useState(calendarDate(3));
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);
  const initializing = useRef(false);
  const requestId = useRef("");
  useEffect(() => {
    if (initializing.current) return;
    initializing.current = true;
    fetch("/api/checkout/session", { method: "POST" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Checkout could not start. Refresh to try again.");
        const session = await response.json();
        const key = `checkout:${book.product ? "retail" : "book"}:${type}:${book.id}`;
        requestId.current = (!session.new_session && sessionStorage.getItem(key)) || crypto.randomUUID();
        sessionStorage.setItem(key, requestId.current);
        setReady(true);
      })
      .catch((error) => setError(error.message));
  }, [book.id, book.product, type]);
  async function confirm(details: ClientDetails) {
    if (sending.current || !ready) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const [request] = await Promise.allSettled([
        fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type,
            ...(book.product ? { product_id: book.id, quantity: book.quantity } : { book_id: book.id }),
            ...details,
            request_id: requestId.current,
            ...(type === "purchase"
              ? { quoted_price: book.price, payment_method: method }
              : { borrow_date: borrowDate, due_date: dueDate }),
          }),
          signal: AbortSignal.timeout(20000),
        }),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
      if (request.status === "rejected")
        throw new Error(
          "Connection interrupted. Try confirming again; your checkout will not be duplicated.",
        );
      const response = request.value;
      const result = await response.json();
      if (!response.ok) {
        // A rejected transaction can be corrected; network errors keep the same retry key.
        if (response.status < 500) {
          requestId.current = crypto.randomUUID();
          sessionStorage.setItem(
            `checkout:${book.product ? "retail" : "book"}:${type}:${book.id}`,
            requestId.current,
          );
        }
        throw new Error(result.error || "Checkout could not be completed.");
      }
      sessionStorage.removeItem(`checkout:${book.product ? "retail" : "book"}:${type}:${book.id}`);
      window.location.replace("/receipts/current");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Connection interrupted. Try confirming again.");
      sending.current = false;
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const details = Object.fromEntries(
      Object.keys(emptyClient).map((key) => [
        key,
        key === "phone"
          ? String(form.get(key) ?? "")
              .trim()
              .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
          : String(form.get(key) ?? "").trim(),
      ]),
    ) as ClientDetails;
    if (details.full_name.split(/\s+/).length < 2) {
      setError("Enter your first and last name.");
      return;
    }
    setClient(details);
    setError("");
    if (type === "purchase") setStep("payment");
    else void confirm(details);
  }
  const maxDue = new Date(Date.parse(borrowDate) + 3 * 86400000).toISOString().slice(0, 10);
  return (
    <>
      <div className="checkout-heading">
        <p className="eyebrow">
          {type === "purchase"
            ? book.product
              ? t("STATIONERY CHECKOUT")
              : t("BOOK CHECKOUT")
            : t("FREE BORROWING")}
        </p>
        <h1>{type === "purchase" ? t("Make it yours.") : t("Your next read awaits.")}</h1>
        {type === "borrowing" && (
          <p>{t("Choose your dates. Borrow for up to three days, free of charge.")}</p>
        )}
      </div>
      {error && (
        <p className="checkout-error" role="alert">
          {problem(error)}
        </p>
      )}
      <div className="checkout-grid" aria-busy={busy}>
        <section className="checkout-panel">
          {busy ? (
            <ProcessingState purchase={type === "purchase"} />
          ) : step === "details" ? (
            <form autoComplete="off" onSubmit={submit}>
              <ClientInformation details={client} />
              {type === "borrowing" && (
                <fieldset className="client-fields">
                  <legend>{t("Borrowing dates")}</legend>
                  <label>
                    {t("Borrowing date")}
                    <input
                      name="borrow_date"
                      type="date"
                      min={calendarDate()}
                      required
                      value={borrowDate}
                      onChange={(event) => {
                        if (event.target.value) {
                          setBorrowDate(event.target.value);
                          setDueDate(
                            new Date(Date.parse(event.target.value) + 3 * 86400000)
                              .toISOString()
                              .slice(0, 10),
                          );
                        }
                      }}
                    />
                  </label>
                  <label>
                    {t("Return date")}
                    <input
                      name="due_date"
                      type="date"
                      min={new Date(Date.parse(borrowDate) + 86400000).toISOString().slice(0, 10)}
                      max={maxDue}
                      required
                      value={dueDate}
                      onChange={(event) => setDueDate(event.target.value)}
                    />
                  </label>
                  <small>
                    {t(
                      "Maximum three days. Return on the selected date; the next reservation may start that day. Future dates create a reservation.",
                    )}
                  </small>
                </fieldset>
              )}
              <button type="submit" disabled={!ready}>
                {type === "purchase" ? t("Continue to payment") : t("Confirm borrowing")}
              </button>
            </form>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void confirm(client);
              }}
            >
              <h2>{t("Choose a simulated payment")}</h2>
              <p className="checkout-notice">
                {t("Demonstration only. No money will be charged. Do not enter card details.")}
              </p>
              <fieldset className="payment-options">
                <legend className="sr-only">{t("Simulated payment method")}</legend>
                {Object.entries(paymentMethods).map(([value, label]) => (
                  <label key={value}>
                    <input
                      type="radio"
                      name="payment_method"
                      value={value}
                      checked={method === value}
                      onChange={() => setMethod(value)}
                      required
                    />
                    <span>{t(label)}</span>
                  </label>
                ))}
              </fieldset>
              <div className="checkout-actions">
                <button type="button" className="secondary" onClick={() => setStep("details")}>
                  {t("Edit information")}
                </button>
                <button type="submit" disabled={!method || !ready}>
                  {t("Confirm simulated purchase")}
                </button>
              </div>
            </form>
          )}
        </section>
        <CheckoutSummary
          product={book.product}
          quantity={book.quantity}
          title={book.title}
          price={book.price}
          type={type}
          borrowDate={borrowDate}
          dueDate={dueDate}
        />
      </div>
    </>
  );
}
