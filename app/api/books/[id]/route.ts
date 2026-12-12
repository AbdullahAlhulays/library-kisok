import { getBook } from "@/lib/books";
import { fail, HttpError, positiveId } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const book = await getBook(positiveId((await params).id));
    if (!book) throw new HttpError(404, "Book not found.");
    return Response.json({ book });
  } catch (error) {
    return fail(error);
  }
}
