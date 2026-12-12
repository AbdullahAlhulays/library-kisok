import type { Metadata } from "next";
import "./globals.css";
import "./library.css";
export const metadata: Metadata = {
  title: "The Reading Room | University Library",
  description:
    "Explore the library in 360 degrees. Discover, borrow, and buy your next read.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
