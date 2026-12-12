import "server-only";
import { HttpError } from "./http";

export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};
export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; content: string; tool_call_id: string };
export type AssistantMessage = Extract<ChatMessage, { role: "assistant" }>;
export type ChatTool = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

// Official non-thinking Chat Completions API: no SDK or AI framework required.
export async function complete(
  messages: ChatMessage[],
  tools: ChatTool[],
  signal: AbortSignal,
  toolChoice: "auto" | "required" | "none" | { type: "function"; function: { name: string } } = "auto",
  jsonReply = false,
): Promise<AssistantMessage> {
  const key = process.env.DeepSeek_API?.trim();
  if (!key)
    throw new HttpError(503, "The library assistant is not configured. Please ask library staff for help.");
  let response: Response;
  try {
    response = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_MODEL?.trim() || "deepseek-flash",
        messages,
        ...(tools.length ? { tools } : {}),
        ...(jsonReply ? { response_format: { type: "json_object" } } : {}),
        tool_choice: toolChoice,
        thinking: { type: "disabled" },
        max_tokens: 4000,
        temperature: 0,
        stream: false,
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      cache: "no-store",
    });
  } catch {
    throw new HttpError(503, "The library assistant did not respond in time. Please try again.");
  }
  if (response.status === 402) throw new ProviderUnavailable();
  if (response.status === 429)
    throw new HttpError(429, "The library assistant is busy. Please try again shortly.");
  if (!response.ok)
    throw new HttpError(
      503,
      "The library assistant is temporarily unavailable. Please ask library staff for help.",
    );
  // Never propagate provider bodies, credentials, reasoning, or error details.
  try {
    const payload = await response.json();
    const choice = payload?.choices?.[0];
    const message = choice?.message;
    if (
      !message ||
      message.role !== "assistant" ||
      !["stop", "tool_calls"].includes(choice.finish_reason) ||
      !(message.content === null || typeof message.content === "string")
    )
      throw new Error();
    const calls = message.tool_calls;
    if (toolChoice === "none" && calls?.length) throw new Error();
    if ((toolChoice === "required" || typeof toolChoice === "object") && !calls?.length) throw new Error();
    if (
      typeof toolChoice === "object" &&
      calls?.some((call: ToolCall) => call.function?.name !== toolChoice.function.name)
    )
      throw new Error();
    if (
      calls !== undefined &&
      (!Array.isArray(calls) ||
        calls.length > 4 ||
        calls.some(
          (c: ToolCall) =>
            !c ||
            typeof c.id !== "string" ||
            c.id.length > 200 ||
            c.type !== "function" ||
            typeof c.function?.name !== "string" ||
            c.function.name.length > 128 ||
            typeof c.function.arguments !== "string" ||
            c.function.arguments.length > 16000,
        ) ||
        new Set(calls.map((c: ToolCall) => c.id)).size !== calls.length)
    )
      throw new Error();
    return { role: "assistant", content: message.content, ...(calls?.length ? { tool_calls: calls } : {}) };
  } catch {
    throw new HttpError(503, "The library assistant returned an incomplete response. Please try again.");
  }
}

export class ProviderUnavailable extends HttpError {
  constructor() {
    super(503, "The library assistant is temporarily unavailable.");
  }
}
