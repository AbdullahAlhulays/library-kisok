import Link from "next/link";
import { notFound } from "next/navigation";
import { getBook } from "@/lib/books";
import Checkout from "@/components/Checkout";
import LibraryBrand from "@/components/LibraryBrand";
export const metadata = { title: "Checkout | University Library", robots: { index: false, follow: false } };
export default async function CheckoutPage({ params, searchParams }: {
  params: Promise<{ bookId: string }>; searchParams: Promise<{ type?: string }>;
}) {
  const { bookId } = await params;
  const type = (await searchParams).type;
  if (!/^\d+$/.test(bookId) || !Number.isSafeInteger(Number(bookId)) || Number(bookId) > 2147483647 || (type !== "purchase" && type !== "borrowing")) notFound();
  const book = await getBook(Number(bookId));
  if (!book) notFound();
  const eligible = type === "purchase" ? book.is_sellable : book.is_borrowable;
  return <main className="checkout-shell"><header className="checkout-header"><LibraryBrand /><Link href="/">Back to Library</Link></header>
    {!eligible || !book.available_count ? <section className="checkout-panel"><h1>This book is unavailable.</h1><p>Please return to the library and choose another book.</p><Link href="/">Return to Library</Link></section> : <Checkout book={book} type={type} />}
  </main>;
}
