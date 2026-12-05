// HttpError and the problem shape (spec 0004). Every error the kernel answers
// goes through `problem`, so clients see one JSON envelope (RFC 9457).

/**
 * Throw from a handler to answer an error status, such as `new HttpError(404)`.
 * The client gets the problem shape with the status's title, plus `detail` when one is given.
 */
export class HttpError extends Error {
  readonly status: number;
  readonly detail: string | undefined;

  constructor(status: number, detail?: string) {
    if (!Number.isInteger(status) || status < 400 || status > 599) {
      throw new RangeError(
        `HttpError status must be a whole number from 400 to 599, got ${String(status)}.`,
      );
    }
    super(detail ?? `HTTP ${status}`);
    this.name = "HttpError";
    this.status = status;
    this.detail = detail;
  }
}

// Internal. The words in this table stay out of exported names and doc comments.
const TITLES: Readonly<Record<number, string>> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  409: "Conflict",
  422: "Unprocessable Content",
  429: "Too Many Requests",
  500: "Internal Server Error",
  503: "Service Unavailable",
};

export function titleFor(status: number): string {
  return TITLES[status] ?? "Error";
}

export interface ProblemOptions {
  readonly title?: string | undefined;
  readonly detail?: string | undefined;
  readonly errors?: Record<string, string[]> | undefined;
  readonly headers?: Record<string, string> | undefined;
}

/** Builds a problem response. `content-type` is exactly `application/problem+json`. */
export function problem(status: number, options: ProblemOptions = {}): Response {
  const body: Record<string, unknown> = {
    type: "about:blank",
    title: options.title ?? titleFor(status),
    status,
  };
  if (options.detail !== undefined) body.detail = options.detail;
  if (options.errors !== undefined) body.errors = options.errors;
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...options.headers, "content-type": "application/problem+json" },
  });
}
