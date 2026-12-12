import "server-only";
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function fail(error: unknown) {
  if (error instanceof HttpError)
    return Response.json({ error: error.message }, { status: error.status });
  if (error instanceof SyntaxError)
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  const code = (error as { code?: string })?.code;
  if (
    code &&
    [
      "23001",
      "23502",
      "23503",
      "23505",
      "23514",
      "23P01",
      "22P02",
      "22003",
      "22007",
      "22008",
    ].includes(code)
  )
    return Response.json(
      {
        error:
          "Invalid record, duplicate value, or a related record prevents this change.",
      },
      { status: 400 },
    );
  if (code === "40001" || code === "40P01")
    return Response.json({ error: "A competing transaction changed this copy. Please try again." }, { status: 409 });
  console.error("Request failed", code ?? "unexpected");
  return Response.json(
    { error: "The service is temporarily unavailable. Please try again." },
    { status: 503 },
  );
}
export function sameOrigin(request: Request) {
  // Next.js can normalize loopback IPs to localhost in request.url.
  const host = request.headers.get("host");
  const protocol = new URL(request.url).protocol;
  if (!host || request.headers.get("origin") !== `${protocol}//${host}`)
    throw new HttpError(403, "A same-origin request is required.");
}
export async function jsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  if (reader) {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > 16000) {
          await reader.cancel();
          throw new HttpError(413, "Request is too large.");
        }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
  }
  const text = Buffer.concat(chunks).toString("utf8");
  const body = JSON.parse(text);
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new HttpError(400, "Expected a JSON object.");
  return body;
}
export function positiveId(value: unknown) {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+$/.test(value)))
    throw new HttpError(400, "Invalid record ID.");
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647)
    throw new HttpError(400, "Invalid record ID.");
  return id;
}
