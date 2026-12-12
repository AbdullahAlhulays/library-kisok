"use client";
import { useLanguage } from "@/components/Language";
import Link from "next/link";

export default function LibraryBrand({ linked = true }: { linked?: boolean }) {
  const { t } = useLanguage();

  const content = (
    <>
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <rect width="44" height="44" rx="13" fill="#124b42" />
        <circle cx="27" cy="14" r="6" fill="#f9bc68" />
        <path d="M7 15Q16 15 22 21Q29 17 37 18V31Q28 30 22 35Q15 30 7 30Z" fill="#fffaeb" />
        <path d="M22 21V34M7 23Q15 23 22 28Q29 23 37 24" fill="none" stroke="#124b42" strokeWidth="2" />
      </svg>
      <span>
        {t("Folio Dune")}
        <small>{t("LIBRARY & STATIONERY")}</small>
      </span>
    </>
  );
  return linked ? (
    <Link className="checkout-brand" href="/">
      {content}
    </Link>
  ) : (
    <div className="checkout-brand">{content}</div>
  );
}
