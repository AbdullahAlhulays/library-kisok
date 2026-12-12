"use client";
import { createContext, useContext, useEffect } from "react";
import { useRouter } from "next/navigation";
import { arabic, arabicError, translatedTitle } from "@/lib/arabic";
import { money as format } from "@/lib/checkout-types";

const Language = createContext(false);
const identity = (s: string) => s;
export function useLanguage() {
  const ar = useContext(Language);
  return {
    ar,
    t: ar ? arabic : identity,
    problem: ar ? arabicError : identity,
    titleOf: ar ? translatedTitle : identity,
    money: (price: string) => (ar ? format(price).replace("SAR", "ر.س") : format(price)),
    locationOf: (name: string) => (ar ? name.replace(/^Studio /, "ركن القرطاسية ‎") : name),
  };
}
export function LanguageProvider({ ar, children }: { ar: boolean; children: React.ReactNode }) {
  useEffect(() => {
    // Browser validation bubbles otherwise follow the operating system language.
    const invalid = (event: Event) => {
      const input = event.target;
      if (
        !(
          input instanceof HTMLInputElement ||
          input instanceof HTMLTextAreaElement ||
          input instanceof HTMLSelectElement
        )
      )
        return;
      input.setCustomValidity("");
      if (!input.validity.valid)
        input.setCustomValidity(
          input.validity.valueMissing
            ? ar
              ? "هذا الحقل مطلوب."
              : "Please fill in this field."
            : input.name === "phone"
              ? ar
                ? arabic(
                    "Enter a Saudi mobile number starting with 05, or an international number starting with +.",
                  )
                : "Enter a valid phone number."
              : input.type === "email"
                ? ar
                  ? arabic("Enter a valid email address.")
                  : "Enter a valid email address."
                : ar
                  ? "تحقق من القيمة المدخلة."
                  : "Check the value entered.",
        );
    };
    const clear = (event: Event) => {
      const input = event.target;
      if (
        input instanceof HTMLInputElement ||
        input instanceof HTMLTextAreaElement ||
        input instanceof HTMLSelectElement
      )
        input.setCustomValidity("");
    };
    document.addEventListener("invalid", invalid, true);
    document.addEventListener("input", clear, true);
    return () => {
      document.removeEventListener("invalid", invalid, true);
      document.removeEventListener("input", clear, true);
    };
  }, [ar]);
  return <Language.Provider value={ar}>{children}</Language.Provider>;
}
export function LanguageSwitch() {
  const router = useRouter();
  const { ar } = useLanguage();
  return (
    <button
      type="button"
      className="language"
      lang={ar ? "en" : "ar"}
      onClick={() => {
        document.cookie = "folio_lang=" + (ar ? "en" : "ar") + "; Path=/; Max-Age=31536000; SameSite=Lax";
        router.refresh();
      }}
    >
      {ar ? "English" : "العربية"}
    </button>
  );
}
export function Copy({ text }: { text: string }) {
  return useLanguage().t(text);
}
