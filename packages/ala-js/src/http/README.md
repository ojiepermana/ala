Tier: 1

# http

The HTTP boundary of the kernel: the contracts an engine implements, the native engine, and the kernel that turns route records into an app's fetch.

## Responsibility

Defines what an app and an HTTP engine are, using only Web standard types, so the engine stays replaceable. An app is anything with `fetch(request)` that returns a `Response`. An engine serves such an app on a port and stops it gracefully. This folder also holds `bunEngine()`, the native engine and the sample adapter (spec 0003). The kernel (spec 0004) matches routes, reads and validates a JSON body with any Standard Schema validator, calls the handler, and answers every error in one problem shape (RFC 9457). Engines never see routes.

## Public API

Exported from the subpath `ala-js/http`:

- `HttpApp` (type): `{ fetch(request: Request): Response | Promise<Response> }`.
- `ServeOptions` (type): `{ port: number; hostname?: string | undefined }`. Port `0` asks the system for a free port.
- `RunningServer` (type): `{ readonly url: URL; stop(): Promise<void> }`.
- `HttpEngine` (type): `{ readonly name: string; serve(app, options): Promise<RunningServer> }`.
- `bunEngine({ logger? })`: returns the native `HttpEngine`, named `"bun"`. With `logger` (spec 0007), the error behind each bare `500` goes to `logger.error` (`app.fetch failed.`, `app.fetch did not resolve to a Response.`, or `The server could not send a response.`, each with `{ error }`) instead of `console.error`. `BunEngineOptions` is the type of the argument.
- `createKernel(routes, { scopes?, scopeMetadata?, logger? })`: builds an `HttpApp` from route records. It throws at boot on a bad pattern, a duplicate method and path, or a status that cannot carry a JSON body. Apps call it through `createApp` in `core`. `KernelOptions` is the type of the second argument. With `logger` (spec 0007), an unexpected error is `logger.error("Request failed.", { ...metadata, method, path, error })` and a failed scope dispose is `Request scope dispose failed.` with the same fields, where `metadata` is what the request's scope was given (so its `requestId`) and `path` never holds the query string. Without one, both go to `console.error` as before. An `HttpError` is never logged.
- `ScopeToken`, `RequestScope`, `ScopeOpener` (types, spec 0005): the seam through which the kernel opens one scope per request. A built container from `ala-js/container` satisfies `ScopeOpener` by shape; `http` never imports it (boundary rule 25).
- `HttpError`: throw `new HttpError(status, detail?)` from a handler to answer a status from 400 to 599 in the problem shape.
- `Route`, `RouteContext`, `Handler`, `HttpMethod`, `PathParams` (types): the plain route record and the handler context (`request`, decoded `params`, validated `body`, and the request's `scope`).
- `StandardSchemaV1` (type): a types only copy of the Standard Schema interface, version 1. It lives in `src/support/` since spec 0006 and is exported again here, so the public name did not move.

Kernel behavior: no path match is `404`; a path that matches under other methods only is `405` with `Allow`. An empty or malformed body on a route with a schema is `400`, a failed validation is `422` with an `errors` record keyed by field path. A handler result that is plain data becomes JSON with the route's status (default `200`), `undefined` becomes `204`, and a `Response` is sent unchanged. Any other thrown value becomes a bare `500` and goes to `console.error`. Every error has `content-type: application/problem+json`.

Scopes (spec 0005): with `scopes` set, each matched request gets `scopes.scope(metadata)`, where the metadata is `scopeMetadata(request)` or, by default, `{ requestId: crypto.randomUUID() }`. A `scopeMetadata` that returns anything but a plain object answers `500`, and `scopeMetadata` without `scopes` is a boot error. Body validation and the handler run inside `scope.run`, and the scope is disposed after the handler settles, also when it throws; a failed dispose goes to `console.error` and leaves the response alone. A `404`, `405`, or bad param `400` opens no scope. Without `scopes`, `context.scope.get()` and `run()` throw `This app has no scopes. Pass a built container as scopes to createApp.` The scope ends when the handler settles, not when a streamed body ends.

Importing the subpath starts no server and opens no port.

## Dependencies

- `support`: the `StandardSchemaV1` type (spec 0006). Otherwise it uses only the Bun global.
- `logging`: the `Logger` type only, through `import type` (boundary rule 26), so nothing from `logging` loads at run time.

## Contracts

`HttpApp`, `HttpEngine`, and the scope seam live in `contracts.ts`, which has no imports. `ScopeOpener` is a kernel seam with one real implementation, not an adapter contract, so it has no fake and no conformance suite. Every engine follows rules E1 to E8 of spec 0003:

- It hands `app.fetch` the standard `Request` it received and returns the app's `Response` unchanged, streams included.
- It never sees routes.
- When `app.fetch` throws, rejects, or resolves to something that is not a `Response`, it answers `500`, `text/plain`, body `Internal Server Error`, writes the error to `console.error`, and keeps serving.
- `stop()` refuses new connections, waits for requests in flight, then resolves. Calling it twice is safe.
- A port that is not an integer from 0 to 65535 rejects with a `RangeError`; a taken port rejects with the host's error. Nothing is left listening.
- Serving reads no environment variable or config file, and an engine factory holds no state.

Known host default of the native engine: Bun closes a connection that sends or receives nothing for 10 seconds (its `idleTimeout`), so a handler or stream that stays silent longer than that is cut off, in every `NODE_ENV`. The engine leaves that default in place until scope 007 adds timeouts on purpose (and scope 009 adds Server Sent Events, which will need it raised).

No fake ships for the engine: the portless path is `app.fetch` itself. The test asset is the conformance suite `httpEngineConformance` in `ala-js/testing`.

## Testing requirements

`packages/ala-js/tests/conformance/bun-engine.test.ts` runs `httpEngineConformance` against `bunEngine`. `kernel.test.ts` covers matching, the boot checks, validation, result mapping, and error mapping. `core/scopes.test.ts` covers the scope flow with the real container. Every new engine, inside `ala-js` or in an adapter package, runs the same suite and passes it unchanged. `bun run outside-view` checks that the built `dist/http/*.d.ts` names no vendor type.

## Compatibility policy

The contract types are public API. The route record, `HttpError`, and the problem shape were first sliced by spec 0004 and may still change in scopes 009, 010, 012, and 013 before the first release. Adding an optional member is a minor change; removing or narrowing one is breaking and needs a migration note. Scope 007 adds a forced stop with a timeout as an optional argument to `stop()`, and scope 009 adds Server Sent Events and cancellation checks to the suite, without breaking these signatures.
