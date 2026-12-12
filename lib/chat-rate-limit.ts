import "server-only";
import { HttpError } from "./http";
const state = globalThis as unknown as { chatBudget?: { expires: number; requests: number; active: number; }; };
// Process-wide budget covers new cookies/reset spam too. Do not trust client IP
// headers. This application runs as a single long-lived Node.js instance.
export function acquireChatBudget(now = Date.now()) {
  const budget = (state.chatBudget ??= { expires: now + 60000, requests: 0, active: 0 });
  if (budget.expires <= now) { budget.expires = now + 60000; budget.requests = 0; }
  if (budget.requests >= 60 || budget.active >= 4) throw new HttpError(429, "The library assistant is busy. Please try again shortly.");
  budget.requests++;
  budget.active++;
  let released = false;
  return () => { if (!released) { released = true; budget.active--; } };
}
