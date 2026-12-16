export const BODY_LIMIT = 2 * 1024 * 1024;

const METHODS: Record<string, "GET" | "POST"> = { capabilities: "GET", contract: "POST", sign: "POST" };

async function readText(body: ReadableStream<Uint8Array> | null): Promise<string | null> {
  if (!body) return "";
  const decoder = new TextDecoder();
  const reader = body.getReader();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > BODY_LIMIT) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

const failure = (status: number, error: string) => Response.json({ error }, { status });

/**
 * Forwards a request to the co-signing service, which sends no CORS headers. Only these
 * endpoints can be reached. The service checks the contents.
 */
export async function proxy(
  request: Request, chain: string, endpoint: string, serviceUrl: string, fetcher: typeof fetch = fetch,
): Promise<Response> {
  const method = Object.hasOwn(METHODS, endpoint) ? METHODS[endpoint] : undefined;
  if (!method || (chain !== "bitcoin" && chain !== "liquid")) return failure(404, "Unknown endpoint.");
  if (request.method !== method) return failure(405, "Method not allowed.");
  let body: string | undefined;
  if (method === "POST") {
    const text = await readText(request.body);
    if (text === null) return failure(413, "The request is larger than 2 MiB.");
    try {
      body = JSON.stringify(JSON.parse(text));
    } catch {
      return failure(400, "The request isn't valid JSON.");
    }
  }
  try {
    const answer = await fetcher(`${serviceUrl.replace(/\/$/, "")}/simplicity-unchained/${chain}/${endpoint}`, {
      method,
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    const text = await readText(answer.body);
    if (text === null) return failure(502, "The service's answer is too large.");
    try {
      return Response.json(JSON.parse(text), { status: answer.status, headers: { "Cache-Control": "no-store" } });
    } catch {
      return failure(502, `The service sent an unreadable answer (${answer.status}).`);
    }
  } catch {
    return failure(503, "The co-signing service can't be reached.");
  }
}
