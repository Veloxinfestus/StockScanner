export class JsonResponseError extends Error {
  readonly status: number;
  readonly bodyText: string;

  constructor(message: string, status: number, bodyText: string) {
    super(message);
    this.name = "JsonResponseError";
    this.status = status;
    this.bodyText = bodyText;
  }
}

/** Parse a fetch Response as JSON; surfaces empty or non-JSON bodies clearly. */
export async function readJsonResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  if (!text.trim()) {
    throw new JsonResponseError(
      response.ok
        ? "Server returned an empty response."
        : `Request failed (${response.status}) with an empty response.`,
      response.status,
      text
    );
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new JsonResponseError(
      `Server returned invalid JSON (HTTP ${response.status}).`,
      response.status,
      text.slice(0, 240)
    );
  }
}
