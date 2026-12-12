import { bookCoverSvg } from "@/lib/book-cover";
export default function BookCover({ title }: { title: string; bookId?: number }) {
  // SVG is generated locally from escaped catalog text; no external image service.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="checkout-cover"
      width="150"
      height="210"
      src={`data:image/svg+xml,${encodeURIComponent(bookCoverSvg(title))}`}
      alt={`Cover for ${title}`}
    />
  );
}
