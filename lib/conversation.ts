import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cookieOptions } from "./auth";
import { HttpError } from "./http";
import type { CatalogSearch } from "./books";

export type ConversationContext = {
  history: { role: "user" | "assistant"; content: string }[];
  results: { id: number; title: string }[];
  selectedId?: number;
  filters?: CatalogSearch;
  productIds?: number[];
  selectedProductId?: number;
  productFilters?: import("./products").ProductSearch;
  countOffset?: number;
};
type Conversation = ConversationContext & { expires: number; busy?: boolean };
const state = globalThis as unknown as { chatConversations?: Map<string, Conversation> };
const conversations = (state.chatConversations ??= new Map<string, Conversation>());
export function emptyContext(): ConversationContext {
  return { history: [], results: [] };
}

export async function forgetConversation() {
  const jar = await cookies();
  const token = jar.get("kiosk_session")?.value;
  if (token) conversations.delete(token);
  jar.set("kiosk_session","",{...cookieOptions,maxAge:0});
}

export async function conversation(reset = false): Promise<Conversation> {
  const jar = await cookies();
  for (const [key, item] of conversations)
    if (item.expires < Date.now() && !item.busy) conversations.delete(key);
  let token = jar.get("kiosk_session")?.value;
  if (reset && token) {
    if (conversations.get(token)?.busy) throw new HttpError(409, "Please wait for your previous question.");
    conversations.delete(token);
    token = undefined;
  }
  if (!token || !conversations.has(token)) {
    if (conversations.size >= 2000) throw new HttpError(503, "Kiosk is busy. Please try later.");
    token = randomBytes(32).toString("hex");
    conversations.set(token, { ...emptyContext(), expires: Date.now() + 2 * 60000 });
  }
  const context = conversations.get(token)!;
  context.expires = Date.now() + 2 * 60000;
  jar.set("kiosk_session", token, { ...cookieOptions, maxAge: 2 * 60 });
  return context;
}

export function remember(context: ConversationContext, user: string, answer: string) {
  context.history.push({ role: "user", content: user }, { role: "assistant", content: answer });
  while (context.history.length > 12 || context.history.reduce((n, m) => n + m.content.length, 0) > 6000)
    context.history.splice(0, 2);
}
