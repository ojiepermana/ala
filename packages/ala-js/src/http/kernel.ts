// The kernel (spec 0004, "What the kernel does with one request"). It turns
// route records into the app's fetch: match, read and validate the body, call
// the handler, and map the result or the thrown value to a Response.

import type { HttpApp } from "./contracts.ts";
import { HttpError, problem } from "./errors.ts";
import { compileRoutes, match } from "./matcher.ts";
import type { Handler, Route, RouteContext } from "./routes.ts";
import type { StandardSchemaV1 } from "./standard-schema.ts";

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

async function handle(route: Route, request: Request, params: Record<string, string>) {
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
  const context: RouteContext = { request, params, body: body as undefined };
  const result = await (route.handler as Handler<RouteContext>)(context);
  return toResponse(result, route);
}

/** Builds the app's fetch from route records. Throws on a bad pattern, status, or duplicate route. */
export function createKernel(routes: readonly Route[]): HttpApp {
  for (const route of routes) checkStatus(route);
  const compiled = compileRoutes(routes);
  return {
    async fetch(request: Request): Promise<Response> {
      const found = match(compiled, request.method, new URL(request.url).pathname);
      if (found.kind === "none") return problem(404);
      if (found.kind === "method") {
        return problem(405, { headers: { allow: found.allow.join(", ") } });
      }
      const params = decodeParams(found.rawParams);
      if (params === undefined) return problem(400);
      try {
        return await handle(found.route, request, params);
      } catch (error) {
        if (error instanceof HttpError) {
          return problem(error.status, { detail: error.detail });
        }
        console.error(error);
        return problem(500);
      }
    },
  };
}
