// The kernel (spec 0004, "What the kernel does with one request"). It turns
// route records into the app's fetch: match, read and validate the body, call
// the handler, and map the result or the thrown value to a Response. With
// `scopes` (spec 0005), each matched request runs inside its own scope.

import type { HttpApp, RequestScope, ScopeOpener } from "./contracts.ts";
import { HttpError, problem } from "./errors.ts";
import { compileRoutes, match } from "./matcher.ts";
import type { Handler, Route, RouteContext } from "./routes.ts";
import type { Logger } from "../logging/index.ts";
import type { StandardSchemaV1 } from "../support/index.ts";

/** Statuses that cannot carry a JSON body, so a route may not declare them. */
const BODYLESS = new Set([204, 205, 304]);

function checkStatus(route: Route): void {
  const { status } = route;
  if (status === undefined) return;
  if (!Number.isInteger(status) || status < 200 || status > 599 || BODYLESS.has(status)) {
    throw new Error(
      `Route ${route.method} ${route.path} declares status ${String(status)}, which the kernel cannot send. ` +
        "Use a whole number from 200 to 599 other than 204, 205, and 304.",
    );
  }
}

function decodeParams(raw: Record<string, string>): Record<string, string> | undefined {
  const params: Record<string, string> = Object.create(null) as Record<string, string>;
  try {
    for (const [name, value] of Object.entries(raw)) params[name] = decodeURIComponent(value);
  } catch {
    return undefined;
  }
  return Object.freeze(params);
}

/** The errors record of a validation failure: issue paths joined with `.`, or `body`. */
function errorsRecord(issues: readonly StandardSchemaV1.Issue[]): Record<string, string[]> {
  const errors: Record<string, string[]> = Object.create(null) as Record<string, string[]>;
  for (const issue of issues) {
    const path = issue.path ?? [];
    const key =
      path.length === 0
        ? "body"
        : path
            .map((segment) => String(typeof segment === "object" ? segment.key : segment))
            .join(".");
    (errors[key] ??= []).push(issue.message);
  }
  return errors;
}

const NOT_JSON = "The request body is not valid JSON.";

/** Reads the body as JSON. `undefined` means it was empty or not valid JSON. */
async function readJson(request: Request): Promise<{ value: unknown } | undefined> {
  const text = await request.text();
  if (text === "") return undefined;
  try {
    return { value: JSON.parse(text) as unknown };
  } catch {
    return undefined;
  }
}

function toResponse(result: unknown, route: Route): Response {
  if (result instanceof Response) return result;
  if (result === undefined) return new Response(null, { status: 204 });
  return Response.json(result, { status: route.status ?? 200 });
}

async function handle(
  route: Route,
  request: Request,
  params: Record<string, string>,
  scope: RequestScope,
) {
  let body: unknown;
  if (route.body !== undefined) {
    const json = await readJson(request);
    if (json === undefined) return problem(400, { detail: NOT_JSON });
    const result = await route.body["~standard"].validate(json.value);
    if (result.issues !== undefined) {
      return problem(422, { title: "Validation failed", errors: errorsRecord(result.issues) });
    }
    body = result.value;
  }
  const context: RouteContext = { request, params, body: body as undefined, scope };
  const result = await (route.handler as Handler<RouteContext>)(context);
  return toResponse(result, route);
}

const NO_SCOPES = "This app has no scopes. Pass a built container as scopes to createApp.";

/** The one scope of an app without `scopes`: reading from it is a clear error. */
const noScope: RequestScope = Object.freeze({
  get(): never {
    throw new Error(NO_SCOPES);
  },
  run(): never {
    throw new Error(NO_SCOPES);
  },
  dispose: () => Promise.resolve(),
});

/** What the kernel knows about a request when it reports an error (spec 0007, AC-14). */
interface Failure {
  readonly logger: Logger | undefined;
  readonly request: Request;
  readonly path: string;
  /** The metadata given to the request's scope, when one was opened. */
  readonly metadata?: Record<string, unknown> | undefined;
}

/** Reports an unexpected error to the logger, or to console.error without one. */
function reportFailure(message: string, error: unknown, failure: Failure): void {
  const { logger, request, path, metadata } = failure;
  if (logger === undefined) {
    console.error(error);
    return;
  }
  let fields: Record<string, unknown>;
  try {
    fields = { ...metadata, method: request.method, path, error };
  } catch {
    // A metadata getter that throws must not turn a 500 into a rejected fetch.
    fields = { method: request.method, path, error };
  }
  logger.error(message, fields);
}

/** Maps a thrown value to a response, the same way for every step of a request. */
function errorResponse(error: unknown, failure: Failure): Response {
  if (error instanceof HttpError) {
    return problem(error.status, { detail: error.detail });
  }
  reportFailure("Request failed.", error, failure);
  return problem(500);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}

/** The second argument of `createKernel`. */
export interface KernelOptions {
  /** Opens one scope per matched request. A built container from `ala-js/container` is one. */
  readonly scopes?: ScopeOpener | undefined;
  /** The metadata of each request's scope. Defaults to `{ requestId: crypto.randomUUID() }`. */
  readonly scopeMetadata?: ((request: Request) => Record<string, unknown>) | undefined;
  /** Receives unexpected errors (spec 0007). Without one they go to console.error. */
  readonly logger?: Logger | undefined;
}

/**
 * Builds the app's fetch from route records. Throws on a bad pattern, status, or duplicate route,
 * and on `scopeMetadata` given without `scopes`.
 */
export function createKernel(routes: readonly Route[], options: KernelOptions = {}): HttpApp {
  for (const route of routes) checkStatus(route);
  const compiled = compileRoutes(routes);
  const { scopes, scopeMetadata, logger } = options;
  if (scopeMetadata !== undefined && scopes === undefined) {
    throw new Error("scopeMetadata needs scopes. Pass a built container as scopes to createApp.");
  }

  const metadataOf = (request: Request): Record<string, unknown> => {
    if (scopeMetadata === undefined) return { requestId: crypto.randomUUID() };
    const metadata: unknown = scopeMetadata(request);
    if (!isPlainObject(metadata)) throw new TypeError("scopeMetadata must return a plain object.");
    return metadata;
  };

  return {
    async fetch(request: Request): Promise<Response> {
      const path = new URL(request.url).pathname;
      const found = match(compiled, request.method, path);
      if (found.kind === "none") return problem(404);
      if (found.kind === "method") {
        return problem(405, { headers: { allow: found.allow.join(", ") } });
      }
      const params = decodeParams(found.rawParams);
      if (params === undefined) return problem(400);
      const { route } = found;

      if (scopes === undefined) {
        try {
          return await handle(route, request, params, noScope);
        } catch (error) {
          return errorResponse(error, { logger, request, path });
        }
      }

      let scope: RequestScope;
      let metadata: Record<string, unknown>;
      try {
        metadata = metadataOf(request);
        scope = scopes.scope(metadata);
      } catch (error) {
        return errorResponse(error, { logger, request, path });
      }
      // The scope's run has returned by the time an error is handled, so the metadata is
      // spread into the record here instead of read through the logger's context.
      const failure: Failure = { logger, request, path, metadata };
      let response: Response;
      try {
        response = await scope.run(() => handle(route, request, params, scope));
      } catch (error) {
        response = errorResponse(error, failure);
      }
      try {
        await scope.dispose();
      } catch (error) {
        reportFailure("Request scope dispose failed.", error, failure);
      }
      return response;
    },
  };
}
