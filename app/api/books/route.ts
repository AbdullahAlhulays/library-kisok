import { searchBooks } from "@/lib/books";
import { fail, HttpError } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams.get("q") ?? "";
    if (q.length > 200)
      throw new HttpError(400, "Search must be at most 200 characters.");
    return Response.json({ books: await searchBooks(q) });
  } catch (error) {
    return fail(error);
  }
}
