// The route helpers (spec 0004). Each returns a plain route record and keeps
// the handler's context type at the call site. Scope 010 adds the rest.

import type { Handler, Route, RouteContext, StandardSchemaV1 } from "../http/index.ts";

/** Options for a route with a JSON body. */
export interface BodyRouteOptions<Schema extends StandardSchemaV1> {
  /** A Standard Schema the body must pass before the handler runs. */
  readonly body: Schema;
  /** The status for plain data results. Defaults to `200`. */
  readonly status?: number | undefined;
}

/** Declares a `GET` route. `params` is typed from the `:name` segments of `path`. */
export function get<const Path extends string>(
  path: Path,
  handler: Handler<RouteContext<Path>>,
): Route {
  return { method: "GET", path, handler };
}

/** Declares a `POST` route with no body schema. */
export function post<const Path extends string>(
  path: Path,
  handler: Handler<RouteContext<Path>>,
): Route;
/** Declares a `POST` route whose JSON body is validated by `options.body` before `handler` runs. */
export function post<const Path extends string, Schema extends StandardSchemaV1>(
  path: Path,
  options: BodyRouteOptions<Schema>,
  handler: Handler<RouteContext<Path, StandardSchemaV1.InferOutput<Schema>>>,
): Route;
export function post(
  path: string,
  optionsOrHandler: BodyRouteOptions<StandardSchemaV1> | Handler<never>,
  handler?: Handler<never>,
): Route {
  if (typeof optionsOrHandler === "function") {
    return { method: "POST", path, handler: optionsOrHandler };
  }
  if (handler === undefined) throw new TypeError(`post("${path}") needs a handler.`);
  const { body, status } = optionsOrHandler;
  return { method: "POST", path, body, status, handler };
}
