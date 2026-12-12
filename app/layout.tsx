import { LanguageProvider } from "@/components/Language";
import { cookies } from "next/headers";
import KioskSession from "@/components/KioskSession";
import type { Metadata } from "next";
import "./globals.css";
import "./library.css";
import "./folio.css";
export async function generateMetadata(): Promise<Metadata> {
  if ((await cookies()).get("folio_lang")?.value === "ar")
    return {
      title: "فوليو ديون | مكتبة وقرطاسية",
      description:
        "تجوّل في مكتبة فوليو ديون، وتصفّح الكتب والقرطاسية واختر ما يناسبك للشراء أو الاستعارة.",
    };
  return {
    title: "Folio Dune | Library & Stationery",
    description:
      "Explore the library in 360 degrees. Discover, borrow, and buy your next read, or shop the stationery studio.",
  };
}
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const ar = (await cookies()).get("folio_lang")?.value === "ar";
  return (
    <html lang={ar ? "ar" : "en"} dir={ar ? "rtl" : "ltr"}>
      <body>
        <LanguageProvider ar={ar}>
          <KioskSession />
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
