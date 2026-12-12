import {cookies} from "next/headers";
import {translatedTitle} from "@/lib/arabic";
import { rateLimit } from "@/lib/auth";
import { conversation } from "@/lib/conversation";
import { answerQuestion } from "@/lib/chat";
import { acquireChatBudget } from "@/lib/chat-rate-limit";
import { getBook } from "@/lib/books";
import { fail, HttpError, jsonBody, positiveId, sameOrigin } from "@/lib/http";
export const runtime = "nodejs";

export async function POST(request: Request) {
  let context: Awaited<ReturnType<typeof conversation>> | undefined;
  let release: (() => void) | undefined;
  let acquired = false;
  try {
    sameOrigin(request);
    await rateLimit("chat", 60, 60);
    const body = await jsonBody(request);
    if (
      Object.keys(body).some((k) => !["message", "selectedBookId", "reset"].includes(k)) ||
      [body.message !== undefined, body.selectedBookId !== undefined, body.reset !== undefined].filter(
        Boolean,
      ).length !== 1
    )
      throw new HttpError(400, "Send one question, book selection, or reset.");
    release = acquireChatBudget();
    if (body.reset === true) {
      await conversation(true);
      return Response.json({ answer: "Conversation cleared. How can I help?", books: [] });
    }
    context = await conversation();
    if (context.busy) throw new HttpError(409, "Please wait for your previous question.");
    context.busy = true;
    acquired = true;
    if (body.selectedBookId !== undefined) {
      const id = positiveId(body.selectedBookId);
      if (!context.results.some((book) => book.id === id) && context.selectedId !== id)
        throw new HttpError(400, "Select a book from your current results.");
      const book = await getBook(id);
      if (!book) throw new HttpError(404, "Book not found.");
      context.selectedId = id;
      const answer = (await cookies()).get("folio_lang")?.value==="ar"?`اخترت ${translatedTitle(book.title)}. تبي أساعدك في كتاب آخر؟`:`Thanks for selecting ${book.title}! Would you like help finding another book?`;
      return Response.json({ answer, books: [book] });
    }
    if (typeof body.message !== "string" || !body.message.trim() || body.message.length > 500)
      throw new HttpError(400, "Enter a question of 1–500 characters.");
    const result = await answerQuestion(context, body.message.trim());
    if (result.ended) {
      context.busy = false;
      await conversation(true);
    } else Object.assign(context, result.context);
    return Response.json({
      products: result.products,
      answer: result.answer,
      books: result.books,
      ...("genres" in result ? { genres: result.genres } : {}),
      ...("ended" in result ? { ended: true } : {}),
    });
  } catch (error) {
    return fail(error);
  } finally {
    if (context && acquired) context.busy = false;
    release?.();
  }
}
