"use client";
import { useState } from "react";
export default function ReceiptActions({ reference }: { reference: string }) {
  const [error, setError] = useState("");
  async function leave() {
    try {
      const response = await fetch("/api/checkout/session", { method: "DELETE" });
      if (!response.ok) throw new Error("Please try returning to the library again.");
      for (const key of Object.keys(sessionStorage)) if (key.startsWith("checkout:")) sessionStorage.removeItem(key);
      // A full navigation clears client-side receipt state on this shared kiosk.
      window.location.replace("/");
    } catch (error) { setError(error instanceof Error ? error.message : "Please try again."); }
  }
  return <div className="receipt-controls">
    <div className="checkout-actions"><a className="checkout-button" href={`/receipts/${reference}/pdf`}>Download PDF</a><button className="secondary" onClick={() => window.print()}>Print</button><button className="secondary" onClick={leave}>Return to Library</button></div>
    <small>Return to Library ends this private receipt session. Download or print your receipt first.</small>
    {error && <p role="alert">{error}</p>}
  </div>;
}
