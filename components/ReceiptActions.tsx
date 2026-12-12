"use client";
import { EndVisit } from "./KioskSession";
export default function ReceiptActions({ shared }: { shared: boolean }) {
  return (
    <div className="receipt-controls">
      <div className="checkout-actions">
        {!shared && (
          <a download="Folio-Dune-receipt.pdf" className="checkout-button" href="/receipts/current/pdf">
            Download PDF
          </a>
        )}
        <button className="secondary" onClick={() => window.print()}>
          Print
        </button>
        <EndVisit label="Return to Library" />
      </div>
      <small>
        This screen closes in two minutes.{" "}
        {shared ? "Please take your printout with you." : "Save your PDF on a personal device only."}
      </small>
    </div>
  );
}
