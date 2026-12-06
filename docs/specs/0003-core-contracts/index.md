# 0003. Core contracts: the HTTP boundary and the wiring rule

**Date**: 2026-12-05
**Status**: Accepted

## Summary

This spec settles the first contracts every later scope builds on. An app is anything with `fetch(request)` that returns a `Response`, and an HTTP engine is anything that can serve such an app on a port and stop it gracefully. Only Web standard types cross that line, so `Bun.serve` today and Elysia later are interchangeable. It also fixes one wiring rule for scopes 004, 007, and 008: a module's setup function gets its infrastructure (such as the database handle) as a plain argument and hands it to its services, with no tokens, no static facades, and no hidden lookups. The build for this scope ships only the HTTP boundary, the native `Bun.serve` engine as the sample adapter, and a contract test suite that the engine passes.

## Requirements

This spec is linked to scope [002](../../scope/002-core-contracts.md). Its **Done when** line is the source of these criteria.

**User stories**:

- As an app developer, I want my app to be a plain object with `fetch`, so that a test calls `app.fetch(new Request(...))` with no port and a server runs the very same code.
- As an adapter author, I want an engine contract that names only Web standard types, so that I can host Ala on another HTTP library without touching the core.
- As a module author, I want my services to receive the database handle as a plain argument, so that a test passes an isolated database the same way the app passes the real one.

**Acceptance criteria**:

- **AC-1**: `ala-js/http` exports the types `HttpApp`, `HttpEngine`, `ServeOptions`, and `RunningServer`, and the function `bunEngine`. No public signature reaches a vendor type: after the build, `scripts/outside-view.ts` searches `packages/ala-js/dist/http/*.d.ts` for the pattern `\b(Server|BunRequest|Serve)\b|Bun\.` (whole words, so `RunningServer` does not match) and fails on any hit, and on any reference to the `bun` module (`from "bun"`, `import("bun")`, `types="bun"`) in those files. Only Web types (`Request`, `Response`, `URL`, `Promise`, `ReadableStream`) and Ala's own types appear. The doc comments in `contracts.ts` say "the native engine", never `Bun.serve`.
- **AC-2**: The contract depends on no adapter. `src/http/contracts.ts` has no import at all. `src/http` imports no npm package, `bun run boundaries` exits 0, and no package gains a runtime dependency.
- **AC-3**: `await bunEngine().serve(app, { port: 0, hostname: "127.0.0.1" })` resolves to a `RunningServer` whose `url` carries the real port the system picked. A request sent to that URL reaches `app.fetch` as a standard `Request` (`instanceof Request` holds, its `url` is absolute) with its method, path, query string, headers, and body intact. The status, headers, and body of the `Response` the app returns reach the client unchanged.
- **AC-4**: When `app.fetch` throws, returns a rejected promise, or resolves to anything that is not `instanceof Response`, the engine answers `500` with the `text/plain` body `Internal Server Error` and nothing about the error, and writes the error to `console.error`. The next request on the same server is served normally. When the port is taken or not an integer from 0 to 65535, `serve` rejects (a `RangeError` for a bad port) and nothing is left listening.
- **AC-5**: `stop()` refuses new connections at once, waits for requests already in flight to finish, and then resolves. A request that was in flight when `stop()` was called still receives its full response. An idle keep alive connection does not hold `stop()` open. Calling `stop()` again after that resolves without error. A request or stream that never finishes holds `stop()` until Bun's default idle timeout (10 seconds of silence) resets it; a configurable timeout is scope 007's, and scope 009 raises it for Server Sent Events.
- **AC-6**: A `Response` whose body is a `ReadableStream` reaches the client chunk by chunk: the app writes chunk 2 only after the client has read chunk 1, and chunk 3 only after chunk 2, so an engine that buffers the body fails. Two `Set-Cookie` response headers both arrive, a binary (not UTF 8) request body arrives byte for byte, and a `204` arrives with no body.
- **AC-7**: `ala-js/testing` exports `httpEngineConformance(label, createEngine)`, which registers `bun:test` tests covering AC-3 to AC-6. The suite reaches the `http` folder through `import type` only, so it is written against the contract alone. `packages/ala-js/tests/conformance/bun-engine.test.ts` runs it for `bunEngine`, and it passes under `bun test` and under `bun test --parallel`. A self test (`src/testing/conformance/http-engine.test.ts`) proves the suite can fail: three broken engines (one that leaks the error text, one that buffers the stream, one whose `stop` resolves before the held request finishes) each make the matching check reject. A test reads the suite source and asserts its import from the `http` folder starts with `import type`.
- **AC-8**: `packages/ala-js/package.json` lists `./http` and `./testing` in `exports`, each with exactly the three conditions of spec 0001 in order. `bun run outside-view` passes with its throwaway app extended to import `bunEngine` and the type `HttpApp` from `ala-js/http` and `httpEngineConformance` from `ala-js/testing`, serve a one line app on port 0, fetch it, and stop it in a `finally` block. The app prints two lines, `1.4.5` then `200`, and the script compares stdout with exactly that. It assigns the suite to a typed constant (`const suite: (label: string, create: () => HttpEngine) => void = httpEngineConformance;`) and never calls it, because `describe` throws outside the test runner. That holds for `bun index.ts`, for `bun check` under the strict app settings, and for the compiled executable (a probe showed `bun build --compile` bundles an import of `bun:test`). Each child step runs through `Bun.spawn` with a 30 second timeout.
- **AC-9**: The root export `ala-js` is unchanged (still exactly `MIN_BUN_VERSION` and `assertSupportedRuntime`). The new `src/http/README.md` opens with `Tier: 1`, the new `src/testing/README.md` opens with `Tier: 3` and lists `http` under Dependencies, and each has the six package facts, with each Dependencies bullet starting with the folder name in backticks.
- **AC-10**: A new boundary rule 24 makes `bun run boundaries` exit 1 when a tier 1 folder other than `core` imports `http`. It has a failing and a passing temp workspace test like every other rule.

## Decision

**Chosen option**: the HTTP boundary is two Web standard contracts in the `http` kernel folder (tier 1), and wiring is plain arguments from a module's setup function.

The three questions the scope names are settled as follows. A module service receives infrastructure as a plain argument from its module's setup function. A handler returns plain data (checked against its response schema once scope 012 lands), or a raw `Response` as the escape hatch. Ala's own matcher in the kernel matches routes, and every engine forwards each request to `app.fetch` untouched.

**Implementation skills**: none.

## Rationale

Reasoning, the options that lost, the call sites that chose these contracts, and the probe log: see [rationale.md](./rationale.md).

## Feature design

### The HTTP boundary (built in this scope)

`packages/ala-js/src/http/contracts.ts`, types only, no imports:

```ts
/** Anything that turns a Web Request into a Web Response. An Ala app is one. */
export interface HttpApp {
  fetch(request: Request): Response | Promise<Response>;
}

export interface ServeOptions {
  /** The port to listen on. 0 asks the system for a free one. */
  port: number;
  /**
   * The interface to bind. When left out, the engine binds all interfaces and `url` uses `localhost`.
   * Pass it for a predictable `url`.
   */
  hostname?: string | undefined;
}

export interface RunningServer {
  /** Where the server listens, with the real port. */
  readonly url: URL;
  /** Refuse new connections, finish requests in flight, then resolve. Safe to call twice. */
  stop(): Promise<void>;
}

/** A replaceable host that serves an HttpApp. The native engine is the default; Elysia arrives in scope 009. */
export interface HttpEngine {
  /** A short name for logs and diagnostics, such as "bun". */
  readonly name: string;
  serve(app: HttpApp, options: ServeOptions): Promise<RunningServer>;
}
```

Rules for every engine:

- **E1.** It hands `app.fetch` the standard `Request` it received. It adds no properties, and the app never relies on `BunRequest` extras such as `params` or `cookies`.
- **E2.** It returns the app's `Response` unchanged. It does not parse, buffer, or rewrite the body, so streams pass through.
- **E3.** It never sees routes. Matching happens inside `app.fetch` (see Question 3).
- **E4.** When `app.fetch` throws, rejects, or resolves to something that is not a `Response`, it answers `500`, `text/plain`, body `Internal Server Error`, writes the error to `console.error` (until scope 006 gives it a logger), and keeps serving. This is a safety net under the kernel's own error mapping (scope 013), not a replacement for it. Probes showed that `Bun.serve` left alone answers a thrown error with an HTML debug page, and a non `Response` value with `200` and a welcome page, so the engine must catch both. A body stream that fails after the headers are sent resets the connection; it cannot become a `500`.
- **E5.** `stop()` is graceful, as AC-5 states. A forced stop with a timeout is scope 007's addition, as an optional argument that does not break this signature. Update from [spec 0008](../0008-application-lifecycle-and-providers/index.md): the forced stop is a process exit in `serve` after `stopTimeout`, so this signature stays as it is.
- **E6.** Serving reads no environment variable and no config file. The caller passes the port (scope 005 supplies it from config, scope 014's `bun ala serve` picks the default, which should bind `127.0.0.1` in development).
- **E7.** If binding fails (a taken port gives a plain `Error` with `EADDRINUSE`), `serve` rejects and nothing is left listening. A port that is not an integer from 0 to 65535 rejects with a `RangeError` before binding. There is no TLS option: TLS ends at a proxy until a later scope adds one.
- **E8.** An engine factory such as `bunEngine()` holds no state. Each `serve` call is an independent server.

`packages/ala-js/src/http/bun-engine.ts` holds `bunEngine(): HttpEngine`, the sample adapter. It calls `Bun.serve({ port, fetch, ...(hostname === undefined ? {} : { hostname }) })` with only a `fetch` handler (no `routes`, so Bun passes a plain `Request`), wraps `app.fetch` in the E4 safety net, builds `url` from `server.url`, and maps `stop()` to `server.stop()` (which drains requests in flight on Bun 1.4.5, see the probe log). A second `stop()` returns the first call's promise. The Bun `Server` object never leaves the function. Scope 009 thickens this engine (Server Sent Events, cancellation, diagnostics events, correlation IDs) and adds `@ala-js/elysia` against the same suite.

**Why the engine has no fake.** Every contract ships with a fake, or a stated reason none is needed. Here the portless path for HTTP is `app.fetch` itself: a test calls it directly and needs no engine. The conformance suite is the test asset this contract ships.

### The conformance suite (built in this scope)

`packages/ala-js/src/testing/conformance/http-engine.ts`:

```ts
import { describe, expect, test } from "bun:test";
import type { HttpApp, HttpEngine } from "../../http/index.ts";

export function httpEngineConformance(label: string, createEngine: () => HttpEngine): void;
```

Each row of the table below is a named check, `(createEngine) => Promise<void>`, kept in an internal list that the suite file does not export from `ala-js/testing`. `httpEngineConformance` registers one `describe(label, ...)` block and wraps each check in `test()` with a 5 second timeout; the self test runs the same checks against broken engines. Each check creates a fresh engine, serves a small `HttpApp` written inside the test on `{ port: 0, hostname: "127.0.0.1" }`, talks to it with the global `fetch` using `new URL(path, running.url)`, and stops the server in a `finally` block, so tests share no state and run safely under `bun test --parallel`. Test apps that ignore the request leave the parameter out, for `noUnusedParameters`. The checks:

| Test | Checks |
|---|---|
| hands the app a standard Request | AC-3: a GET and a POST; `instanceof Request`, absolute `url`, method, path, query, a custom header, a text body, and a binary body byte for byte |
| returns the app's Response unchanged | AC-3, AC-6: status `201`, a custom header, two `Set-Cookie` headers, the body; a `204` with no body |
| reports the real port | AC-3: `url.port` is not `"0"`, and a request to `url` reaches the app |
| answers 500 when the app fails | AC-4: a throw, a rejected promise, and a non `Response` value each give the bare `500`, then a normal request succeeds |
| rejects a bad port | AC-4: port `70000` rejects with `RangeError`; serving twice on the first server's port rejects |
| stops gracefully | AC-5: a warm up request first (leaving an idle keep alive connection), then a request held open by a promise the test controls, `stop()` called, a new request sent with `connection: close` is refused (the fetch rejects and the app's call counter does not move), the held request released (always, in `finally`) and answered in full, `stop()` resolves within 2 seconds, a second `stop()` resolves |
| passes a streamed body through | AC-6: the app writes each chunk only after the client read the one before (gate promises), so buffering fails |

Scope 009 adds Server Sent Events and cancellation tests to the same suite.

### Fakes and conformance suites: the file pattern

This closes the spec 0001 follow up. Every later contract uses this pattern.

| Thing | Where | Shape |
|---|---|---|
| Contract types | `src/<capability>/contracts.ts`, exported from the folder's `index.ts` | Types only, no imports of other folders unless the README lists them |
| Fake | `src/testing/fakes/<capability>.ts`, exported from `ala-js/testing` | `fake<Name>()` returns a new instance each call. No module level state, so a fake belongs to the app instance a test builds. |
| Conformance suite | `src/testing/conformance/<contract>.ts`, exported from `ala-js/testing` | `<contract>Conformance(label, create)` registers `bun:test` tests. It reaches the capability through `import type` only. |
| Suite run for a driver inside `ala-js` | `packages/ala-js/tests/conformance/<driver>.test.ts` | Calls the suite with the driver's factory |
| Suite run for an adapter package | `adapters/<vendor>/tests/conformance.test.ts` | Imports the suite from `ala-js/testing` |

### Tiers and folders (updates spec 0001)

| Folder | Tier | Change |
|---|---|---|
| `core` | 1 | Confirmed. Scopes 003, 007, and 008 add `createApp` and `defineModule` here. |
| `http` | 1 | Was 2. It is the kernel boundary: `createApp` in `core` returns an `HttpApp` built on the kernel's matcher, and rule 9 puts a contract a lower tier needs in that lower tier. `http` imports no other folder. |
| `routing` | 2 | Unchanged. Route builders, groups, middleware, and named routes (scope 010) produce the route records the `http` kernel matches. |
| `contracts` | none | Not created. Each capability exports its own contract types from its own folder. |
| `support` | none | Not created until a second folder needs the same helper. |
| `testing` | 3 | Created here, for the conformance suite. |

"Domain must not depend on HTTP" inside `ala-js` now rests on rule 6 (tier 0 imports nothing), rule 3 (tier 1 never imports `routing`), and the new rule 24 (among tier 1 folders only `core` may import `http`). Spec 0001 was updated to match when this spec was written.

### Question 1: how a module service receives infrastructure (the wiring rule)

Decided here, built by scopes 003 (first slice), 004, 007, and 008. The quickstart module, as the app author writes it:

```ts
// modules/employee/service.ts
import type { SQL } from "bun";

export function employeeService(db: SQL) {
  return {
    async create(name: string) {
      const [row] = await db`INSERT INTO employees (name) VALUES (${name}) RETURNING id, name`;
      return row;
    },
    async find(id: number) {
      const [row] = await db`SELECT id, name FROM employees WHERE id = ${id}`;
      return row;
    },
  };
}

// modules/employee/index.ts
import { defineModule } from "ala-js";
import { employeeService } from "./service.ts";
import { employeeRoutes } from "./routes.ts";

export const employee = defineModule({
  name: "employee",
  setup({ db }: { db: SQL }) {
    const service = employeeService(db);
    return { routes: employeeRoutes(service), exports: { service } };
  },
});

// app.ts
import { createApp } from "ala-js";
import { SQL } from "bun";
import { employee } from "./modules/employee/index.ts";

export const app = createApp({ provide: { db: new SQL("sqlite://people.db") }, modules: [employee] });

// employee.test.ts
const app = createApp({ provide: { db: new SQL(":memory:") }, modules: [employee] });
const res = await app.fetch(new Request("http://test/employees", { method: "POST", body: '{"name":"Sam"}' }));
```

The rules the wiring scopes build to:

- **W1. Setup is a plain function.** A module's `setup` runs once per app instance at boot. Its single argument is a record of named values: what the app passes in `provide`, plus the `exports` of each module it names in `uses`. It returns `{ routes?, exports?, stop? }`. It is not a class, and nothing calls it again per request.
- **W2. Services take arguments.** Services are plain functions or objects that `setup` creates and hands their dependencies to. They never import an app global, read a container, call a static facade, or look anything up by name. A test builds a service by calling it with a fake or an isolated database.
- **W3. Missing pieces fail early.** `createApp` is typed so that a `provide` record missing a key any module's `setup` reads is a compile error. Inferring that across a list of modules is not trivial, so scope 003 prototypes the typing, and the runtime message from scope 007 is the fallback if the typing proves too costly.
- **W4. A provider is a function.** A provider (scope 007) is a plain function from what it needs to the named values it adds, such as `database(config)` returning `{ db }`. Providers run in declared order to fill `provide`, and their `stop` hooks run in reverse at shutdown.
- **W5. The container stays behind `provide`.** The container (scope 004) is optional machinery that can compute `provide` entries with singleton or transient lifetimes and bind a replaceable contract to an implementation. A typed token appears only where such a binding crosses a package line. Setup functions and services only ever see plain values, never the container. A scoped (per request) value reaches a handler through its context argument (see Question 2), never through `setup`.
- **W6. No global app.** `createApp` returns a new, independent instance on every call. A test passes its own database and its own fakes in `provide` and asserts on those same objects, so tests run side by side under `test.concurrent`.
- **W7. Modules meet through exports.** A module uses another module only through the `exports` that module returns, named in `uses`. Scope 008 designs `uses`, the cycle check, and the walls.

### Question 2: what a handler returns (with scope 012)

```ts
type Handler<Context> = (context: Context) => unknown | Promise<unknown>;
```

A `Response` is detected at run time (`instanceof Response`); the type cannot single it out, because `unknown` absorbs it.

- **Plain data** becomes a JSON response with the route's declared success status, `200` when none is declared (a POST that creates declares `201`). Once scope 012 lands and the route declares a response schema, the data is type checked against it and any field the schema does not list is dropped before it is sent.
- **`undefined`** becomes `204` with an empty body. A handler that forgets `return` therefore answers `204`; the docs say so. How `null`, a bare string, and a `BigInt` serialize is decided in scopes 009 and 012.
- **A `Response`** is sent as is. It is the escape hatch for streams, Server Sent Events, files, and custom headers, and it skips the response schema. The docs say so.
- **A thrown error** goes to the kernel's error mapping (scope 013). Until 013, the kernel answers `500` like the engine's safety net.
- **The context** carries the standard `request`, the route `params` that Ala parsed, the validated `body` and `query` (scope 012), and what middleware adds, such as the signed in user (scopes 010, 020). Handlers never receive a `BunRequest`.

### Question 3: who matches routes (with scope 009)

Ala's own matcher, inside the `http` kernel, matches every route. `app.fetch` is the one place a request is resolved, so a route resolves the same way in a portless test and behind any engine. Engines forward every request untouched (rule E3) and never see the route table. Scope 009 may later compile static routes to native `Bun.serve` `routes` as a measured optimization (scope 038 benchmarks), only if `app.fetch` stays the reference behavior and the conformance suite stays green.

### Value sourcing

| Action | Value | Source |
|---|---|---|
| `serve` | Port and hostname | `ServeOptions` from the caller. Scope 005 supplies config, scope 014 picks the CLI default. |
| `serve` | `RunningServer.url` | `server.url` from `Bun.serve`, which carries the real port when `port` is 0, and uses `localhost` when `hostname` is left out |
| `serve` | The bound interface when `hostname` is left out | All interfaces (the `Bun.serve` default) |
| Each request | The `Request` the app sees | The engine host builds it (Bun builds an absolute URL from the `Host` header) |
| Each request | The `Response` the client sees | `app.fetch`, unchanged |
| Safety net | Status `500`, body `Internal Server Error`, `text/plain` | Fixed literal, decided here |
| `stop()` | When it resolves | `server.stop()` on Bun, which resolves after requests in flight finish |

### Key invariants

- No vendor type crosses the contract (AC-1).
- A suite run never leaves a server listening: every test stops what it started.
- Importing `ala-js/http` or `ala-js/testing` starts no server and opens no port (spec 0001 rule 11).

### Security model

The engine's safety net never sends an error message or stack trace to the client. Request size limits, timeouts, and the error response shape belong to scopes 009, 013, and 030.

### Critical test scenarios

- Happy path: serve, send a POST with a body and query, get the app's exact response, verifies **AC-3**.
- Failure case: the app throws, the client gets a bare `500`, the next request works, verifies **AC-4**.
- Shutdown: a held request survives `stop()` while a new connection is refused, verifies **AC-5**.
- Streaming: chunks arrive in order, verifies **AC-6**.
- Outside view: an app outside the repository imports the new subpaths with strict settings and serves a request, verifies **AC-1** and **AC-8**.

## Build plan

Tracer Bullet: the thinnest real path from a Web `Request` through a real port to a Web `Response` first, then the suite that pins it, then the outside view that proves an app can reach it.

1. Create `src/http/` with `contracts.ts`, `index.ts`, and a `README.md` (`Tier: 1`, the six facts), and add the `./http` entry to `exports`, satisfies **AC-1**, **AC-2**, **AC-8**, **AC-9**
2. Write `bunEngine()` in `src/http/bun-engine.ts` following rules E1 to E6, satisfies **AC-3**, **AC-4**, **AC-5**, **AC-6**
3. Create `src/testing/` with `conformance/http-engine.ts`, `index.ts`, and a `README.md` (`Tier: 3`, lists `http`), and add the `./testing` entry to `exports`, satisfies **AC-7**, **AC-8**, **AC-9**
4. Add `packages/ala-js/tests/conformance/bun-engine.test.ts`, which runs the suite for `bunEngine`, satisfies **AC-7**
5. Add the suite self test with three broken engines and the `import type` assertion, satisfies **AC-7**
6. Extend `scripts/outside-view.ts`: the two new subpaths in the throwaway app, the two line output, `Bun.spawn` with timeouts, and the `.d.ts` vendor name search after the build, satisfies **AC-1**, **AC-8**
7. Add boundary rule 24 to `scripts/boundaries/rules.ts` with its temp workspace tests (its row is already in the spec 0002 rule table), satisfies **AC-10**
8. Update `packages/ala-js/README.md` (Public API) and run `bun run gate` and `bun run outside-view`, satisfies **AC-2**, **AC-9**

The exact `exports` entries:

```json
"./http": {
  "@ala-js/source": "./src/http/index.ts",
  "types": "./dist/http/index.d.ts",
  "bun": "./src/http/index.ts"
},
"./testing": {
  "@ala-js/source": "./src/testing/index.ts",
  "types": "./dist/testing/index.d.ts",
  "bun": "./src/testing/index.ts"
}
```

README Dependencies lines: `http` writes `None. It uses only the Bun global.`; `testing` writes ``- `http`: the engine contract the suite checks.``

## Consequences

**Positive**:

- The first contract is two small interfaces of Web types, so a second engine is a short adapter, not a port of the framework.
- Tests and servers resolve requests through the same `app.fetch`.
- The wiring rule lets a small module have zero framework ceremony: one setup function, plain arguments.
- Scopes 004, 007, and 008 build one design instead of three overlapping ones.

**Negative / tradeoffs**:

- Ala owns a route matcher instead of reusing native `Bun.serve` routes. The cost is code to maintain and a possible speed gap, which scope 038 measures.
- `http` at tier 1 means `import "ala-js"` will load the small kernel once scope 003 adds `createApp`, even in a worker process that serves no HTTP. It loads code but starts nothing.
- Setup runs once per app, so a per request value cannot be injected through it. Scoped values travel through the handler context, which is one more thing to learn than Laravel's container.
- `ala-js/testing` imports `bun:test` at runtime, so an app imports that subpath only from test files.

**Neutral**:

- Spec 0001's responsibility map changes: `http` becomes tier 1, and `contracts` and `support` are not created.
- Every later contract follows the file pattern for fakes and suites above.

## Follow-up

- [ ] Scope 003: build the first slice of `createApp` and `defineModule` in `core` (W1, W2, W3, W6) and the first matcher in `http`, serving the quickstart's validated route through `bunEngine`.
- [ ] Scopes 004, 007, 008: design the container, providers, and module walls as one pass from W1 to W7.
- [ ] Scope 009: add Server Sent Events, cancellation, diagnostics events, and correlation IDs to the engine and the suite, then `@ala-js/elysia` against the same suite.
- [ ] Scope 012: the response schema check and field stripping for plain data handlers.
- [ ] Scope 013: the error mapping the engine's safety net sits under.
- [ ] Scope 038: measure Ala's matcher against native `Bun.serve` routes before any compile step is added.
- [ ] Scopes 009 and 030: carry the client address without breaking E1, for example an additive `fetch(request, info?: { remoteAddress?: string })` that each engine fills, so rate limits and trusted proxies have a peer IP.
- [ ] Scope 014: default `bun ala serve` to `127.0.0.1` in development, since leaving `hostname` out binds all interfaces.
