"use client";
import { useLanguage, LanguageSwitch } from "@/components/Language";
import { EndVisit } from "@/components/KioskSession";
export default function Missing() {
  const { ar } = useLanguage();
  return (
    <main className="login">
      <LanguageSwitch />
      <h1>{ar ? "الصفحة غير متاحة" : "Page unavailable"}</h1>
      <EndVisit label="Return to Library" />
    </main>
  );
}
