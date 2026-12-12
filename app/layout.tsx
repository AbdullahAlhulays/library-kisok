import KioskSession from "@/components/KioskSession";
import type { Metadata } from "next";
import "./globals.css";
import "./library.css";
import "./folio.css";
export const metadata: Metadata = {
  title: "Folio Dune | Library & Stationery",
  description:
    "Explore the library in 360 degrees. Discover, borrow, and buy your next read, or shop the stationery studio.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><KioskSession />{children}</body>
    </html>
  );
}
