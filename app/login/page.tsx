"use client";
import { LanguageSwitch, useLanguage } from "@/components/Language";
import LibraryBrand from "@/components/LibraryBrand";
import Link from "next/link";
import LoginForm from "@/components/LoginForm";
export default function LoginPage() {
  const { t } = useLanguage();

  return (
    <main className="login">
      <LibraryBrand />
      <LanguageSwitch />
      <h1>{t("Staff sign in")}</h1>
      <p>{t("Authorized library staff can manage records here.")}</p>
      <LoginForm />
      <p>
        <Link href="/">{t("Return to the public kiosk")}</Link>
      </p>
    </main>
  );
}
