import { LanguageSwitch } from "@/components/Language";
import { cookies } from "next/headers";
import { arabic } from "@/lib/arabic";
import { findProducts } from "@/lib/products";
import { EndVisit } from "@/components/KioskSession";
import { notFound } from "next/navigation";
import { getBook } from "@/lib/books";
import Checkout from "@/components/Checkout";
import LibraryBrand from "@/components/LibraryBrand";
export async function generateMetadata() {
  return {
    title:
      (await cookies()).get("folio_lang")?.value === "ar"
        ? "إتمام الطلب | فوليو ديون"
        : "Checkout | Folio Dune",
    robots: { index: false, follow: false },
  };
}
export default async function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookId: string }>;
  searchParams: Promise<{ type?: string; item?: string; quantity?: string }>;
}) {
  const t = (await cookies()).get("folio_lang")?.value === "ar" ? arabic : (v: string) => v;

  const { bookId } = await params;
  const { type, item, quantity } = await searchParams;
  if (
    !/^\d+$/.test(bookId) ||
    !Number.isSafeInteger(Number(bookId)) ||
    Number(bookId) > 2147483647 ||
    (type !== "purchase" && type !== "borrowing")
  )
    notFound();
  if (item === "product") {
    const [product] = await findProducts({ product_id: Number(bookId) });
    const units = Number(quantity ?? 1);
    if (type !== "purchase" || !product || !Number.isInteger(units) || units < 1 || units > 99) notFound();
    return (
      <main className="checkout-shell">
        <header className="checkout-header">
          <LibraryBrand linked={false} />
          <LanguageSwitch />
          <EndVisit />
        </header>
        {product.stock < units ? (
          <p role="alert">
            {t("There are only")} {product.stock} {t("left. Please choose another quantity.")}
          </p>
        ) : (
          <Checkout
            book={{ id: product.id, title: product.name, price: product.price, product, quantity: units }}
            type="purchase"
          />
        )}
      </main>
    );
  }
  if (item || quantity) notFound();
  const book = await getBook(Number(bookId));
  if (!book) notFound();
  const eligible = type === "purchase" ? book.is_sellable : book.is_borrowable;
  return (
    <main className="checkout-shell">
      <header className="checkout-header">
        <LibraryBrand linked={false} />
        <LanguageSwitch />
        <EndVisit />
      </header>
      {!eligible || !book.available_count ? (
        <section className="checkout-panel">
          <h1>{t("This book is unavailable.")}</h1>
          <p>{t("Please return to the library and choose another book.")}</p>
          <EndVisit label="Return to Library" />
        </section>
      ) : (
        <Checkout book={book} type={type} />
      )}
    </main>
  );
}
