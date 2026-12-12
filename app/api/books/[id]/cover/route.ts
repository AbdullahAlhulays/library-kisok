import { getBook } from "@/lib/books";
import { bookCoverSvg } from "@/lib/book-cover";
import { fail, HttpError, positiveId } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const book = await getBook(positiveId((await params).id));
    if (!book) throw new HttpError(404, "Book not found.");
    return new Response(bookCoverSvg(book.title), { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return fail(error); }
}
