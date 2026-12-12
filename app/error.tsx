"use client";
import { LanguageSwitch, useLanguage } from "@/components/Language";
import { EndVisit } from "@/components/KioskSession";

export default function ErrorPage({ retry }: { retry: () => void }) {
  const { t } = useLanguage();
  return (
    <main className="login">
      <LanguageSwitch />
      <h1>{t("The service is temporarily unavailable. Please try again.")}</h1>
      <button onClick={retry}>{t("Try again")}</button>
      <EndVisit label="Return to Library" />
    </main>
  );
}
