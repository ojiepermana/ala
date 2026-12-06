// The route record (spec 0004). A route is a plain value, so tests, a route
// list, and OpenAPI extraction can all read the same records.

import type { RequestScope } from "./contracts.ts";
import type { StandardSchemaV1 } from "./standard-schema.ts";

/** The methods a route may declare today. `HEAD` and `OPTIONS` wait for scope 009. */
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

type SegmentParam<Segment extends string> = Segment extends `:${infer Name}` ? Name : never;

type ParamNames<Path extends string> = Path extends `${infer Head}/${infer Tail}`
  ? SegmentParam<Head> | ParamNames<Tail>
  : SegmentParam<Path>;

/**
 * `PathParams<"/employees/:id">` is `{ readonly id: string }`. A path with no parameter gives an
 * empty record, and a path typed only as `string` gives a record of strings.
 */
export type PathParams<Path extends string> = string extends Path
  ? Readonly<Record<string, string>>
  : { readonly [Name in ParamNames<Path>]: string };

export interface RouteContext<Path extends string = string, Body = undefined> {
  /** The standard Request, untouched. When the route declares a body schema, its body has been read. */
  readonly request: Request;
  /** Route parameters, decoded, always strings. */
  readonly params: PathParams<Path>;
  /** The validated output of the route's body schema, or `undefined` when the route declares none. */
  readonly body: Body;
  /**
   * The request's scope. `scope.get(Token)` reads a scoped value. Without `scopes` on `createApp`,
   * `get` and `run` throw.
   */
  readonly scope: RequestScope;
}

/**
 * A route handler. It may return plain data (sent as JSON), `undefined` (sent as `204`), or a
 * `Response` (sent unchanged), directly or through a promise.
 */
export type Handler<Context> = (context: Context) => unknown;

/** A plain route record. The handler's context type is erased here; the helpers keep it at the call site. */
export interface Route {
  readonly method: HttpMethod;
  readonly path: string;
  /** The status for plain data results. Defaults to `200`. */
  readonly status?: number | undefined;
  /** A Standard Schema for the JSON body. When present, the body is read and validated first. */
  readonly body?: StandardSchemaV1 | undefined;
  readonly handler: Handler<never>;
}
