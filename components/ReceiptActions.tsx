"use client";
import { LanguageSwitch, useLanguage } from "@/components/Language";
import { EndVisit } from "./KioskSession";
export default function ReceiptActions({ shared }: { shared: boolean }) {
  const { t } = useLanguage();

  return (
    <div className="receipt-controls">
      <div className="checkout-actions">
        <LanguageSwitch />
        {!shared && (
          <a download="Folio-Dune-receipt.pdf" className="checkout-button" href="/receipts/current/pdf">
            {t("Download PDF")}
          </a>
        )}
        <button className="secondary" onClick={() => window.print()}>
          {t("Print")}
        </button>
        <EndVisit label="Return to Library" />
      </div>
      <small>
        {t("This screen closes in two minutes.")}{" "}
        {shared ? t("Please take your printout with you.") : t("Save your PDF on a personal device only.")}
      </small>
    </div>
  );
}
