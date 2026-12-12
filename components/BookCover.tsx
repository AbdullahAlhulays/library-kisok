import { bookCoverSvg, bookCoverUrl } from "@/lib/book-cover";
export default function BookCover({ title, bookId }: { title: string; bookId?: number }) {
  // SVG is generated locally from escaped catalog text; no external image service.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="checkout-cover" width="150" height="210" src={bookId ? bookCoverUrl(bookId) : `data:image/svg+xml,${encodeURIComponent(bookCoverSvg(title))}`} alt={`Cover for ${title}`} />;
}
