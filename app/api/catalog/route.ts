import { availableCatalog } from "@/lib/books";
import { fail } from "@/lib/http";
export const runtime = "nodejs";
export async function GET() {
  try {
    return Response.json({ books: await availableCatalog() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return fail(error); }
}
