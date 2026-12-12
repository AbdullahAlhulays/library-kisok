"use client";
import { useLanguage } from "@/components/Language";
export default function ProcessingState({ purchase }: { purchase: boolean }) {
  const { t } = useLanguage();

  return (
    <div className="checkout-processing" role="status" aria-live="polite">
      <span className="checkout-spinner" aria-hidden="true" />
      <h2>{purchase ? t("Processing simulated payment") : t("Confirming your borrowing")}</h2>
      <p>{t("Please keep this page open while we confirm your transaction.")}</p>
    </div>
  );
}
