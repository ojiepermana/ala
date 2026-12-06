# 0004. Walking skeleton: the first thread from boot to a validated route

**Date**: 2026-12-05
**Status**: Accepted

## Summary

This spec designs the thinnest real path through Ala: one command boots the reference app, which loads its config, registers one module, hands a service its dependency as a plain argument, and serves a validated employee route through the native engine. It fixes the small choices that path needs: how a module declares routes, what a validation error looks like on the wire, how the app shuts down on a stop signal, and how a missing dependency is caught while you type. Each choice is a first slice of a later scope (005, 007, 010, 012, 013), kept small on purpose so those scopes can thicken it without a rewrite. No database, no external HTTP framework, and no generated client are involved.

## Requirements

This spec is linked to scope [003](../../scope/003-walking-skeleton.md). Its **Done when** line, the [employee quickstart](../../quickstart.md), and [spec 0003](../0003-core-contracts/index.md) are the source of these criteria.

**User stories**:

- As an app developer, I want to boot my app with one command and see where it listens, so that I can try my first route within minutes.
- As a module author, I want to declare a route as a plain function with a schema, so that my handler receives input that is already validated and typed.
- As an API client, I want every error to share one JSON shape, so that I can handle a validation error and a missing record the same way.
- As a module author, I want a missing dependency to fail while I type, and again at boot with a clear message, so that it never fails on the first request.
- As an operator, I want a stop signal to finish requests in flight and then exit, so that a deploy never cuts a response in half.

**Acceptance criteria**:

- **AC-1 (boot)**: From the repository root, `bun apps/reference/main.ts` starts the reference app on the native engine and prints exactly one line to stdout, `Listening on http://127.0.0.1:3000/`, when `PORT` and `HOST` are not set. With `PORT=0` the line carries the real port the system picked. The app's `package.json` has `start` (`bun main.ts`) and `dev` (`bun --watch main.ts`) scripts.
- **AC-2 (create)**: `POST /employees` with the body `{"name":"Sam"}` answers `201`, a `content-type` that starts with `application/json`, and the body `{"id":1,"name":"Sam"}` on a fresh app. The next valid POST gets `id` 2. A name with outer spaces is stored and returned trimmed. The request needs no `content-type` header.
- **AC-3 (read)**: `GET /employees/1` after that POST answers `200` and `{"id":1,"name":"Sam"}`. An `id` with no employee, and an `id` that is not a positive whole number written in plain digits (`abc`, `0`, `1.5`, `01`, `1e0`, `0x1`), each answer `404` in the problem shape of AC-6.
- **AC-4 (validation error)**: `POST /employees` with `{"name":""}`, with `{"name":"   "}`, or with `{}` answers `422`, `content-type: application/problem+json`, and a body with exactly the keys `type` (`"about:blank"`), `title` (`"Validation failed"`), `status` (`422`), and `errors`, where `errors.name` is a nonempty list of strings. For the blank name the list is `["Name must not be blank"]`. Nothing is stored: the next valid POST on that app still gets the next unused `id`.
- **AC-5 (malformed body)**: A POST to a route that declares a body schema, with a body that is empty or is not valid JSON, answers `400` in the problem shape with `title` `"Bad Request"` and `detail` `"The request body is not valid JSON."`. The schema and the handler do not run.
- **AC-6 (no match, and the problem shape)**: A path no route matches answers `404`. A path that matches under another method answers `405` with an `Allow` header that lists the methods declared for that path, in declared order with repeats removed, joined by `, `. Every error the kernel produces has the header `content-type: application/problem+json` exactly (no charset), with `type` `"about:blank"`, a `title`, and a `status` equal to the HTTP status, plus `detail` or `errors` only where this spec says so.
- **AC-7 (handler errors)**: When a handler throws `new HttpError(404)`, the client gets `404` in the problem shape with `title` `"Not Found"`. `new HttpError(409, "Already exists.")` adds `detail` `"Already exists."`. When a handler throws anything else, or returns a rejected promise, the client gets `500` with `title` `"Internal Server Error"`, no `detail`, and nothing from the error, the error is written to `console.error`, and the next request is served normally.
- **AC-8 (handler results)**: Plain data becomes a JSON response with the route's declared `status`, or `200` when none is declared. `undefined` becomes `204` with no body. A returned `Response` is sent unchanged.
- **AC-9 (wiring)**: `createApp` calls each module's `setup` exactly once, in list order, with a view of `provide`. Two apps built from the same modules share no state: an employee created in one is a `404` in the other. `createApp` throws before returning when two modules share a name, when two routes share a method and path, when a path pattern is not valid, when a route declares a `status` the kernel cannot send, or when `setup` returns a promise. Importing `apps/reference/app.ts` opens no port.
- **AC-10 (missing dependency)**: A `provide` record that lacks a key a module's `setup` argument type requires is a type error under `bun check`. Type tests pin this with `@ts-expect-error`, next to passing cases for one module, two modules with different needs, a module that needs nothing (where `provide` may be left out), and a `provide` with extra keys no module reads (which is allowed). Each case sits inside a `test()` block, and each `@ts-expect-error` line is paired with an `expect(...).toThrow(...)` on the exact message below, so the file passes under both `bun check` and `bun test`. Optional needs are not supported yet: every key in a module's needs type is required in `provide`, and scope 008 decides optional ones. When the types are bypassed, `createApp` throws `Module "employee" needs "employees", but createApp was given no such key in provide.` at boot, before any request.
- **AC-11 (config)**: `loadConfig(env)` in the reference app returns a frozen `{ port, hostname }`. `PORT` defaults to `3000` and `HOST` to `127.0.0.1` when unset or empty. A `PORT` that is not a whole number from 0 to 65535 makes it throw an `Error` whose message names `PORT` and the rule, and never repeats the value. `main.ts` prints that message to stderr and exits with code 1 without a stack trace. `loadConfig` is the only place the app reads the environment.
- **AC-12 (shutdown)**: On the first `SIGINT` or `SIGTERM`, the server refuses new connections, a request in flight still receives its full response, each module's `stop` hook then runs in reverse module order, and the process exits with code 0. If a stop step rejects, the error goes to `console.error`, the remaining steps still run, and the exit code is 1. A second signal while stopping exits at once with code 1. These exit codes are those of the `bun main.ts` process itself; the code a wrapping `bun run` reports is not part of this criterion. `running.stop()` does the same graceful stop without exiting the process and removes the signal listeners, and rejects with one `AggregateError` if any step failed. `serve` with `signals: false` registers no listener at all, which is what tests use. Calling `app.stop()` or `running.stop()` twice returns the first call's promise.
- **AC-13 (the proof)**: `apps/reference/app.test.ts` proves AC-2 to AC-4 through `app.fetch(new Request(...))` with no listening port, on an app the test builds itself with its own store. One more test sends the same POST through `serve` on `{ port: 0, hostname: "127.0.0.1" }` and gets the same status and body, so the portless path and the served path agree.
- **AC-14 (packaging)**: `ala-js` still has no runtime dependency. The root export adds `createApp`, `defineModule`, and `serve` with every type their signatures reach (`App`, `Module`, `ModuleSetupResult`, `ModuleNeeds`, `CreateAppOptions`, `ServeAppOptions`, `RunningApp`), and `src/index.test.ts` is updated to the new exact key list. `ala-js/http` adds the kernel, the route types, `HttpError`, and the Standard Schema types. `ala-js/routing` is a new subpath with `get` and `post`, listed in `exports` with the three conditions of spec 0001. The `core`, `http`, and new `routing` READMEs are current (`routing` opens with `Tier: 2` and lists `http`; `core` lists `http`). The reference app imports only public subpaths plus `valibot`. `bun run gate` passes, and `bun run outside-view` passes with its throwaway app extended to build an app with one module and one `post` route, call `app.fetch`, and print the status as a third line, so the expected stdout becomes `1.4.5`, `200`, `201`. That route declares `status: 201` and a body schema written by hand as a `StandardSchemaV1` object (the throwaway app has no Valibot), and its handler reads `body.name`, which proves the inferred types survive the `.d.ts` files. The app also holds one `@ts-expect-error` case for a missing `provide` key, inside a function that is referenced with `void` and never called. No doc comment or exported name in `src/http` contains the word `Server` (the title table stays internal), so the vendor name search of spec 0003 keeps passing.

## Decision

**Chosen option**: a first slice of each owning scope, sized to this one thread, with the kernel in `http`, the app functions in `core`, thin route helpers in `routing`, and everything else in the reference app.

Routes are plain records made by the helper functions `get` and `post`. The route input is checked by any Standard Schema validator (a shared interface that validation libraries implement), and the reference app uses Valibot. Errors use problem details (RFC 9457, a standard JSON error envelope) with an `errors` record keyed by field. Config is a plain function in the app. A `serve` helper owns the stop signals. A missing dependency is caught by the types and again at boot.

**Implementation skills**: none.

## Rationale

Reasoning, the options that lost, and what each choice leaves to its owning scope: see [rationale.md](./rationale.md).

## Feature design

### Where the code lands

| Piece | Location | Public from | Owner scope that thickens it |
|---|---|---|---|
| Standard Schema types | `packages/ala-js/src/http/standard-schema.ts` | `ala-js/http` | 012 |
| Route types, `HttpError` | `src/http/routes.ts`, `src/http/errors.ts` | `ala-js/http` | 009, 010, 013 |
| Matcher and kernel | `src/http/matcher.ts`, `src/http/kernel.ts` | `ala-js/http` (`createKernel`) | 009 |
| `get`, `post` | `src/routing/methods.ts`, `src/routing/index.ts`, `src/routing/README.md` | `ala-js/routing` (new) | 010 |
| `defineModule`, `createApp` | `src/core/module.ts`, `src/core/app.ts` | `ala-js` | 004, 007, 008 |
| `serve` | `src/core/serve.ts` | `ala-js` | 007, 014 |
| Reference app | `apps/reference/` | private | 039 |

`src/http/contracts.ts` is not touched, so it still has no import (spec 0003, AC-2). The exact `exports` entry to add:

```json
"./routing": {
  "@ala-js/source": "./src/routing/index.ts",
  "types": "./dist/routing/index.d.ts",
  "bun": "./src/routing/index.ts"
}
```

README Dependencies lines: `routing` writes ``- `http`: the route record type its helpers return.``; `core` writes ``- `http`: the kernel and the native engine that `createApp` and `serve` build on.``

### The Standard Schema types

`standard-schema.ts` is a types only copy of the `StandardSchemaV1` interface from the Standard Schema specification, version 1 (the spec is written to be copied, so no package is needed). It exports the type `StandardSchemaV1` with its nested `Props`, `Result`, `Issue`, `PathSegment`, `InferInput`, and `InferOutput` members, exactly as the specification names them. It lives in `http` because the kernel reads it, and a contract a lower tier needs lives in that lower tier (spec 0001, rule 9). Scope 012 may export it again from `ala-js/validation`.

### Routes and the handler context

```ts
// ala-js/http
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** `PathParams<"/employees/:id">` is `{ readonly id: string }`. A path with no parameter gives an empty record. */
export type PathParams<Path extends string> = /* inferred from the `:name` segments */;

export interface RouteContext<Path extends string = string, Body = undefined> {
  /** The standard Request, untouched. When the route declares a body schema, its body has been read. */
  readonly request: Request;
  /** Route parameters, decoded, always strings. */
  readonly params: PathParams<Path>;
  /** The validated output of the route's body schema, or `undefined` when the route declares none. */
  readonly body: Body;
}

export type Handler<Context> = (context: Context) => unknown;

/** A plain route record. The handler's context type is erased here; the helpers keep it at the call site. */
export interface Route {
  readonly method: HttpMethod;
  readonly path: string;
  readonly status?: number | undefined;
  readonly body?: StandardSchemaV1 | undefined;
  readonly handler: Handler<never>;
}

export class HttpError extends Error {
  readonly status: number;
  readonly detail: string | undefined;
  constructor(status: number, detail?: string);
}

/** Builds the app's fetch from route records. Throws on a bad pattern or a duplicate method and path. */
export function createKernel(routes: readonly Route[]): HttpApp;
```

How the record erases the handler type (`Handler<never>` above, or another form that passes lint) is a local detail for the build. `HttpError` throws a `RangeError` when `status` is not a whole number from 400 to 599. `createKernel` throws at boot when a route's `status` is not a whole number from 200 to 599, or is 204, 205, or 304 (statuses that cannot carry a JSON body). A `status` option without a `body` option, and any option on `get`, are left out on purpose until scope 010.

```ts
// ala-js/routing
export function get<const Path extends string>(path: Path, handler: Handler<RouteContext<Path>>): Route;
export function post<const Path extends string>(path: Path, handler: Handler<RouteContext<Path>>): Route;
export function post<const Path extends string, Schema extends StandardSchemaV1>(
  path: Path,
  options: { readonly body: Schema; readonly status?: number },
  handler: Handler<RouteContext<Path, StandardSchemaV1.InferOutput<Schema>>>,
): Route;
```

Only `get` and `post` ship now. `put`, `patch`, the name for the `DELETE` helper (`delete` is a reserved word), route names, groups, middleware, and query validation belong to scope 010 and 012. A call site may write `import * as route from "ala-js/routing"` and then `route.post(...)`, which matches the sample in the spec 0003 rationale.

### The matcher

- A pattern starts with `/` and is split on `/`. A segment is either static text or `:name`, where `name` matches `[A-Za-z_][A-Za-z0-9_]*` and is unique within the pattern. No wildcard, no optional segment, no regular expression.
- A pattern with an empty segment (which includes a trailing slash, except the root pattern `/`) or with `:` anywhere but at the start of a segment is not valid, and `createKernel` throws.
- The kernel matches `new URL(request.url).pathname` segment by segment. Matching is exact: `/employees/` does not match `/employees`, and case matters. Static segments are compared as raw text, with no decoding.
- A parameter matches only a nonempty segment, so `/employees/` does not match `/employees/:id`.
- Two routes are duplicates when their method and their shape are the same, where every parameter counts as the same segment: `GET /x/:id` and `GET /x/:key` are duplicates.
- Routes are tried in declared order (modules in list order, then each module's routes in array order) and the first match wins.
- A parameter value is decoded with `decodeURIComponent`. A value that cannot be decoded answers `400` with `title` `"Bad Request"` and no `detail`.
- `HEAD` and `OPTIONS` get no special treatment: they answer `405` unless a route declares them, and the type does not allow that yet. Scope 009 decides.

### What the kernel does with one request

1. Match the path. No path match gives `404`. A path match under other methods only gives `405` with `Allow`.
2. If the route has a `body` schema: read `await request.text()`, then `JSON.parse`. An empty body or a parse error gives the `400` of AC-5. The `content-type` header is not checked.
3. Call `schema["~standard"].validate(value)` and await the result. If it has `issues`, answer `422` with the errors record built as below. Otherwise `context.body` is the result's `value`.
4. Call the handler with `{ request, params, body }` and await it.
5. Map the result as AC-8 says: a `Response` as is, `undefined` to `204`, anything else through `Response.json(data, { status })`. How `null`, a bare string, and a `BigInt` serialize is still open (spec 0003, scopes 009 and 012), and no test pins it here.
6. Map a thrown value: an `HttpError` to its status in the problem shape, anything else to the `500` of AC-7 plus `console.error(error)` (until scope 006 gives the kernel a logger). One `try` covers steps 2 to 5, so an error thrown by the body read, by the schema's `validate`, or while turning the result into JSON (a circular object, a `BigInt`) is handled the same way as one thrown by the handler.

This replaces one sentence of spec 0003 (Question 2), which said that until scope 013 the kernel answers a thrown error like the engine's plain text safety net. The kernel's `500` is in the problem shape from now on.

The engine's own safety net (spec 0003, rule E4) stays underneath and should never fire for an Ala app.

### The problem shape

Every kernel error is built by one internal function and sent with `content-type: application/problem+json`:

```json
{ "type": "about:blank", "title": "Validation failed", "status": 422, "errors": { "name": ["Name must not be blank"] } }
```

- `title` comes from a fixed table by status: 400 `Bad Request`, 401 `Unauthorized`, 403 `Forbidden`, 404 `Not Found`, 405 `Method Not Allowed`, 409 `Conflict`, 422 `Unprocessable Content`, 429 `Too Many Requests`, 500 `Internal Server Error`, 503 `Service Unavailable`, and `Error` for any other status. The one exception is the kernel's own validation failure, whose title is `Validation failed`.
- `detail` appears only for the malformed JSON case and for an `HttpError` built with a detail.
- `errors` appears only for a validation failure. Each issue's key is its `path` joined with `.` (for a segment object, its `key`; every segment through `String()`), so a nested field reads `address.city` and a list item reads `tags.0`. An issue with no path, or an empty one, uses the key `body`. Each value is the list of that key's `message` strings, in issue order. The record is built on an object with no prototype (`Object.create(null)`), so a field named `__proto__` or `constructor` is an ordinary key.
- Messages come from the validator as they are. The kernel adds no input value of its own to any error.

### Modules and the app

```ts
// ala-js
export interface ModuleSetupResult {
  readonly routes?: readonly Route[] | undefined;
  /** Collected but not used until scope 008 designs `uses`. */
  readonly exports?: object | undefined;
  /** Runs once at shutdown. Hooks run in reverse module order. */
  readonly stop?: (() => void | Promise<void>) | undefined;
}

/** Bare `Module` (needs `never`) is the type that accepts any module. */
export interface Module<Needs extends object = never> {
  readonly name: string;
  readonly setup: (needs: Needs) => ModuleSetupResult;
}

/** An identity function that keeps the type of what `setup` needs. */
export function defineModule<Needs extends object = {}>(module: Module<Needs>): Module<Needs>;

export interface App extends HttpApp {
  /** Runs the modules' stop hooks in reverse order. Safe to call twice. */
  stop(): Promise<void>;
}

export function createApp<const Modules extends readonly Module<never>[]>(options: {
  readonly modules: Modules;
  readonly provide: /* the intersection of every module's Needs; optional when that is empty */;
}): App;

/** The named forms of the two types above, exported so an add on can write its own declarations (spec 0001, rule 10). */
export type ModuleNeeds<Modules> = /* the intersection */;
export type CreateAppOptions<Modules> = /* the options object */;
```

The exact generic spelling is the prototype this scope owes (rule W3). The contract is AC-10: the type tests in `src/core/app.types.test.ts` must pass under `bun check`, and the same inference must survive the built `.d.ts` files in the outside view. If the full inference cannot be made to work for both, stop and report it instead of weakening AC-10 silently, because that changes a spec 0003 rule.

Boot rules for `createApp`:

- It is synchronous. It calls each `setup` once, in list order. A `setup` that returns a promise makes `createApp` throw `Module "<name>" returned a promise from setup. Setup must be synchronous.` (async work belongs to providers, scope 007).
- `provide` may hold keys no module reads. Every key of a module's needs type is required, and an empty or need free module list gives an empty needs type, not `never`.
- `setup` receives a guard view of `provide`: one `Proxy` per module over a frozen shallow copy of `provide`. Its `get` returns the value for an own key, and throws the AC-10 message for a string key the copy does not own. Destructuring `{ employees }` in the `setup` signature is what triggers it, and a destructuring default does not help, because the read itself throws. The guard never throws for a symbol key, `then`, or `toJSON`, and it throws only while `setup` is running. After `setup` returns, a missing key reads as `undefined`, so a module that keeps the view and reads it later is not guarded.
- It throws `Two modules are named "<name>".` on a repeated name, and lets `createKernel` throw on a bad pattern or on `Two routes are declared for <METHOD> <path>.`
- It collects all routes, builds one kernel, and returns `{ fetch, stop }`. Nothing is global: every call returns an independent app (rule W6).
- `stop()` awaits each hook in reverse order. A hook that throws does not skip the rest. If any failed, `stop()` rejects with an `AggregateError` after all have run.

### serve

```ts
// ala-js
export interface ServeAppOptions {
  readonly port: number;
  readonly hostname?: string | undefined;
  /** Defaults to the native engine. */
  readonly engine?: HttpEngine | undefined;
  /** Register the stop signal listeners. Defaults to true. Tests pass false. */
  readonly signals?: boolean | undefined;
}

export interface RunningApp {
  readonly url: URL;
  /** Stop the server, then the app, without exiting the process. Safe to call twice. */
  stop(): Promise<void>;
}

export function serve(app: App, options: ServeAppOptions): Promise<RunningApp>;
```

- It calls `assertSupportedRuntime()`, then `engine.serve(app, { port, hostname })`. If that rejects, `serve` rejects and no signal listener is left behind.
- Unless `signals` is `false`, it then registers one listener each for `SIGINT` and `SIGTERM` with `process.on`. The first signal runs the graceful path: `await running.stop()` (the engine's), then `await app.stop()`, with both attempted even if the first rejects. A failure is written to `console.error`. Then it calls `process.exit(0)`, or `process.exit(1)` if any step failed.
- A second signal during the graceful path calls `process.exit(1)` at once.
- There is no timeout. A request that never finishes is cut by the engine's 10 second idle reset (spec 0003, AC-5), and a second signal is the way out before that. A configurable timeout is scope 007's. Update from [spec 0008](../0008-application-lifecycle-and-providers/index.md): `serve` now takes `stopTimeout`, default 10 seconds.
- `RunningApp.stop()` runs the same two steps, removes both listeners, and never exits the process. If any step failed it rejects with one `AggregateError` that holds every failure.
- `bun --watch` restarts the process without sending these signals, so stop hooks do not run on a watch restart.
- `serve` prints nothing and reads no environment variable. The caller prints the address.

### The reference app

```
apps/reference/
  package.json          private, name "ala-reference", type "module",
                        dependencies: "ala-js": "workspace:*", "valibot" (current 1.x, pinned with a caret)
  README.md             what the app is, the boot command, the two routes
  main.ts               the only file with side effects
  app.ts                builds and exports the app
  config.ts             loadConfig
  config.test.ts
  app.test.ts
  modules/employee/
    index.ts            defineModule
    routes.ts           employeeRoutes(service)
    service.ts          employeeService(store)
    store.ts            EmployeeStore type, memoryEmployeeStore()
```

```ts
// modules/employee/store.ts
export interface Employee { readonly id: number; readonly name: string }
export interface EmployeeStore {
  insert(name: string): Promise<Employee>;
  find(id: number): Promise<Employee | undefined>;
}
/** A new, empty store on every call. Ids start at 1 and rise by 1. */
export function memoryEmployeeStore(): EmployeeStore;

// modules/employee/service.ts
export function employeeService(store: EmployeeStore) {
  return {
    create: (name: string) => store.insert(name),
    find: (id: number) => store.find(id),
  };
}

// modules/employee/routes.ts
import * as v from "valibot";
import { HttpError } from "ala-js/http";
import { get, post } from "ala-js/routing";

const NewEmployee = v.object({
  name: v.pipe(v.string(), v.trim(), v.nonEmpty("Name must not be blank")),
});

export function employeeRoutes(service: EmployeeService) {
  return [
    post("/employees", { body: NewEmployee, status: 201 }, ({ body }) => service.create(body.name)),
    get("/employees/:id", async ({ params }) => {
      const id = /^[1-9][0-9]*$/.test(params.id) ? Number(params.id) : Number.NaN;
      const employee = Number.isSafeInteger(id) ? await service.find(id) : undefined;
      if (employee === undefined) throw new HttpError(404);
      return employee;
    }),
  ];
}

// modules/employee/index.ts
export const employee = defineModule({
  name: "employee",
  setup({ employees }: { employees: EmployeeStore }) {
    const service = employeeService(employees);
    return { routes: employeeRoutes(service), exports: { service } };
  },
});

// app.ts
export const app = createApp({ provide: { employees: memoryEmployeeStore() }, modules: [employee] });

// main.ts
const config = loadConfig();              // on error: console.error(message), process.exit(1)
const running = await serve(app, config); // on error: console.error(message), process.exit(1)
console.log(`Listening on ${running.url.href}`);
```

The store methods return promises so that the service does not change shape when the next step (the employee proof) replaces the store with the `db` handle. `store.ts` is expected to be deleted then. The service knows nothing about HTTP: it returns `undefined` for a missing employee, and the route decides that this means `404`.

`config.ts` exports `loadConfig(env: Record<string, string | undefined> = Bun.env)`. It validates with a Valibot schema: `PORT` is digits only and from 0 to 65535, `HOST` is a nonblank string, and an empty string counts as unset for both. On failure it throws `Error("Invalid configuration: PORT must be a whole number from 0 to 65535.")` or `Error("Invalid configuration: HOST must not be blank.")`. Every check in the schema carries its own message, so no default validator message (which may repeat the received value) can reach the output. Bun loads a `.env` file from the working directory by itself, which is the repository root for the AC-1 command.

**Data model sketch**: one in memory entity, `Employee { id: number, name: string }`, both required. `id` is a counter owned by the store instance, starting at 1. `name` is the trimmed, nonblank input. Nothing is persisted, and a restart empties it. The table arrives with the employee proof (scopes 016 and 017).

**State transitions**: none.

**API surface**:

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `/employees` | POST | JSON body `name: string` (required, nonblank after trim) | `201`, `id`, `name` | public | `400` malformed JSON, `422` validation |
| `/employees/:id` | GET | path `id` (positive whole number) | `200`, `id`, `name` | public | `404` unknown or malformed id |
| any other path | any | none | none | public | `404`, or `405` with `Allow` |

**Value sourcing**:

| Action | Value produced / displayed | Source |
|---|---|---|
| Boot | Port and hostname | `loadConfig`: `PORT` and `HOST` from `Bun.env`, defaults `3000` and `127.0.0.1` (fixed here) |
| Boot | The `Listening on ...` line | `main.ts`, from `running.url.href`, which the engine builds from the real port (spec 0003) |
| Boot | The store the service receives | `provide.employees` in `app.ts`, a fresh `memoryEmployeeStore()` |
| POST | `body.name` | The output `value` of the Valibot schema (trimmed) |
| POST | `id` | The store's counter: 1 for the first insert on that instance, then plus 1 |
| POST | Status `201` | The route's declared `status` option |
| GET | `id` to look up | `Number(params.id)` when `params.id` matches `/^[1-9][0-9]*$/`, with `params.id` decoded from the path by the matcher |
| GET | `id`, `name` in the response | The `Employee` the store returns |
| 422 | `errors` keys | Each issue's `path` joined with `.`, or `body` when there is none |
| 422 | `errors` messages | Each issue's `message` from the validator. `Name must not be blank` is the literal in the app's schema |
| 422, 4xx, 500 | `type`, `title`, `status` | `about:blank`, the fixed title table above, the HTTP status |
| 400 | `detail` | Fixed literal `The request body is not valid JSON.` |
| `HttpError` | `detail` | The second constructor argument, when given |
| 405 | `Allow` | The methods of every route whose pattern matches the path, in declared order |
| Missing dependency | The error message | Module `name` and the missing key read through the guard view |
| Config error | The error message | Fixed text per variable, written in `config.ts`. Never the variable's value |
| Shutdown | Exit code | `0` after a clean graceful stop, `1` after a failed step or a second signal |

**Key invariants**:

- `app.fetch` is the one place a request is resolved, so a portless test and a served request behave the same (spec 0003, Question 3).
- A request that fails validation never reaches the handler or the service.
- No client ever receives an error message, a stack trace, or a class name from an unexpected error.
- An app holds no global state. `createApp` and `memoryEmployeeStore` return fresh instances.
- Importing any `ala-js` subpath, or `apps/reference/app.ts`, starts no server, registers no signal listener, and reads no environment variable. Only `main.ts` does those things.

**Security model**: both routes are public on purpose. The skeleton has no sign in, so the default bind is `127.0.0.1` and the app is not meant to be deployed. Validation messages come from the validator and may describe the received type, and they go back only to the client that sent the input. The request body size is limited only by the engine's default, and rate limits, body limits, and security headers belong to scope 030. The config error never prints a value, which keeps the rule ready for the secrets of scope 005.

**Configuration required**:

- `PORT`: the port to listen on. Optional, default `3000`. `0` asks the system for a free port.
- `HOST`: the interface to bind. Optional, default `127.0.0.1`.

**Critical test scenarios**:

- Happy path: build an app with a fresh store, POST Sam through `app.fetch`, read it back with GET, verifies **AC-2**, **AC-3**, **AC-13**.
- Validation failure: POST a blank name, get the exact `422` body, then POST a valid name and get `id` 1, verifies **AC-4**.
- Malformed input and no match: a broken JSON body gives `400`, an unknown path `404`, and `PUT /employees` gives `405` with `Allow: POST`, verifies **AC-5**, **AC-6**.
- Handler failure: a kernel test route throws a plain `Error` with a secret in its message, the `500` body does not contain it, and the next request succeeds, verifies **AC-7**.
- Missing dependency: the type test fails to compile without `@ts-expect-error`, and the cast version throws the exact message at `createApp`, verifies **AC-10**.
- Served path: the same POST through `serve` on port 0 with `signals: false` gives the same status and body, verifies **AC-13**.
- Shutdown: a test spawns a fixture app with `Bun.spawn`. The fixture prints `ready <url>` once it listens and `held` when the held request reaches its handler, and it releases that request when it reads a line from stdin. The test waits for `held`, sends `SIGTERM`, writes the release line, and sees the held request answered in full and exit code 0. A second run never writes the release line and sends a second signal, and sees exit code 1. Verifies **AC-12**. These two tests are skipped on Windows, where these signals do not exist in the same form.
- Boot: `apps/reference/main.test.ts` spawns `bun apps/reference/main.ts` with `PORT=0`, reads the `Listening on` line, fetches the printed address, and stops it with `SIGINT`. A run with `PORT=abc` exits with code 1 and a message that names `PORT`, verifies **AC-1**, **AC-11**.

## Build plan

Tracer Bullet: tasks 1 to 4 stand up the thinnest thread through every layer (a route record, the kernel, a module, the app, the engine, the real boot command). Tasks 5 to 12 thicken one segment each.

1. [x] Probe first, on Bun 1.4.5. (a) Prototype the `defineModule` and `createApp` typing with `src/core/app.types.test.ts`, build the `.d.ts` files, and confirm the inference still holds from the declarations. If AC-10 cannot be met in both places, stop and report it before anything is built on the API. (b) Probe `process.on("SIGINT" | "SIGTERM")` in a script run by `bun file.ts`, a second signal during an awaited stop, and `Bun.spawn(...).kill("SIGTERM")` from a test. Record what you find in the [table of Bun behaviors](../../js-bun-idioms.md#bun-behaviors-to-design-around). If a probe contradicts this spec, stop and report it. Satisfies **AC-10**, **AC-12**
2. [x] Add `src/http/routes.ts`, `matcher.ts`, and `kernel.ts` with static paths only and the plain data result, then `src/routing/` with `post(path, handler)`, its README, and the `./routing` export. Satisfies **AC-8**, **AC-14**
3. [x] Add `defineModule` and `createApp` in `src/core/` with the typing from task 1 (no guard view yet), export them and their types from the root, update `src/index.test.ts` to the new key list, and update the `core` README. Satisfies **AC-9**, **AC-14**
4. [x] Create `apps/reference` with the employee module (POST only, no schema yet), `app.ts`, a first `app.test.ts` through `app.fetch`, `serve` without signals, and `main.ts` with a fixed port. Run `bun apps/reference/main.ts` and curl it. Satisfies **AC-1**, **AC-13**
5. [x] Add `standard-schema.ts`, the `body` option on `post`, the JSON read, validation, and the problem shape for `400` and `422`. Add `valibot` to the app (commit the changed `bun.lock`, because CI installs with a frozen lockfile) and the `NewEmployee` schema. Confirm on the installed Valibot that a missing `name` reports the path `name`. Satisfies **AC-2**, **AC-4**, **AC-5**
6. [x] Add `:name` parameters and `PathParams` to the matcher with its pattern and duplicate rules, `get`, `HttpError`, `404`, `405` with `Allow`, the `500` mapping, and the boot check on `status`. Add the GET route and the store's `find`. Satisfies **AC-3**, **AC-6**, **AC-7**, **AC-9**
7. [x] Add the guard view and the remaining boot errors (repeated module name, async setup), and finish the type test file with its paired runtime checks. Satisfies **AC-9**, **AC-10**
8. [x] Add `config.ts` with its test, and wire `main.ts` to it with the stderr message and exit code 1. Add the `start` and `dev` scripts. Satisfies **AC-1**, **AC-11**
9. [x] Add signal handling, the `signals` option, and `app.stop()` to `serve`, the module `stop` hooks, the spawned shutdown test with its fixture under `packages/ala-js/tests/fixtures/`, and `apps/reference/main.test.ts`. Satisfies **AC-12**, **AC-1**
10. [x] Add the served path test to the reference app. Satisfies **AC-13**
11. [x] Extend `scripts/outside-view.ts` as AC-14 says, with the expected stdout changed to the three lines. Satisfies **AC-10**, **AC-14**
12. [x] Update the `http` and `packages/ala-js` READMEs (Public API), write `apps/reference/README.md`, then run `bun run gate` and `bun run outside-view`. Satisfies **AC-14**

## Consequences

**Positive**:

- Every later scope has a running thread to thicken, and a real app that fails loudly when a public API is not enough.
- A route is a plain value, so tests, `route:list` (scope 010), and OpenAPI extraction (scope 033) can read the same records.
- The error envelope is a published standard, so clients and OpenAPI tools already know it.
- A missing dependency is caught twice, at compile time and at boot, never at the first request.

**Negative / tradeoffs**:

- This spec fixes small parts of five later scopes before their own specs: the route record and helper signatures (010), the body schema option (012), the problem shape and `HttpError` (013), the `serve` shutdown order (007), and `PORT` and `HOST` (005). Those scopes may still change them before the first release, but each change now costs a migration of the reference app.
- `import "ala-js"` now loads the kernel and the native engine, even in a process that serves no HTTP. It loads code and starts nothing.
- The guard view is a `Proxy`, a small piece of indirection in an otherwise plain design. It exists only to turn a missing key into a clear boot error, and it guards only reads made while `setup` runs.
- A module cannot have an optional need yet. Every key its `setup` type names must be in `provide`.
- The kernel reads the body of a route that declares a schema, so that route's handler cannot read the raw body again. A raw body for webhook signature checks is a question for scope 012.
- The `422` title `Validation failed` is not the standard status phrase that RFC 9457 suggests for `about:blank`. Scope 013 should give validation errors their own `type` address, which makes the custom title regular.
- The reference app gains the first npm runtime dependency in the workspace (`valibot`). `ala-js` itself stays at zero.
- `bun --watch` restarts the whole process on a change. The faster in place reload the quickstart describes waits for scope 014.

**Neutral**:

- `ala-js/routing` is created ahead of scope 010 with two functions. Spec 0001's responsibility map already places it at tier 2, so no map change is needed.
- The Standard Schema types sit in `http`, not in a `validation` folder. Scope 012 decides whether to export them again from there.
- `store.ts` in the reference app is temporary and goes away when the database arrives.

## Follow-up

- [ ] Scope 005: replace the app's `config.ts` with the real config system, keeping `PORT` and `HOST`, and the rule that an error never prints a value.
- [x] Scope 007: async providers, a configurable shutdown timeout as an optional argument of `serve`, and a logger in place of `console.error`. Decided in [spec 0008](../0008-application-lifecycle-and-providers/index.md).
- [ ] Scope 008: use the collected `exports` for `uses`, and decide whether the guard view stays.
- [ ] Scope 009: `HEAD` and `OPTIONS`, how `null` and bare strings serialize, and whether static routes are matched before parameter routes.
- [ ] Scope 010: `put`, `patch`, the `DELETE` helper's name, names, groups, and middleware on the same route record.
- [ ] Scope 012: response schemas, query validation, and whether `ala-js/validation` exports the Standard Schema types again.
- [ ] Scope 013: a `type` address per error kind (which also settles the `422` title), correlation IDs on `500`, and domain errors that do not import `HttpError`.
- [ ] Scope 014: `ala serve`, and a probe of `bun --hot` with `serve` (signal listeners must not pile up across reloads).
- [ ] `AGENTS.md`: record `Declined: Agent Skill and MCP search for Valibot (spec 0004)` under Agent skills. `/sync` or `/audit` owns that edit.
- [ ] After the build: the "Immediately after 003" row of the scope index (the employee proof) is the next step. It swaps `provide.employees` for a `db` handle.
