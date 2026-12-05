Tier: 1

# http

The HTTP boundary of the kernel: the contracts an engine implements, and the native engine.

## Responsibility

Defines what an app and an HTTP engine are, using only Web standard types, so the engine stays replaceable. An app is anything with `fetch(request)` that returns a `Response`. An engine serves such an app on a port and stops it gracefully. This folder also holds `bunEngine()`, the native engine and the sample adapter (spec 0003). Scope 003 adds the kernel's route matcher here; engines never see routes.

## Public API

Exported from the subpath `ala-js/http`:

- `HttpApp` (type): `{ fetch(request: Request): Response | Promise<Response> }`.
- `ServeOptions` (type): `{ port: number; hostname?: string | undefined }`. Port `0` asks the system for a free port.
- `RunningServer` (type): `{ readonly url: URL; stop(): Promise<void> }`.
- `HttpEngine` (type): `{ readonly name: string; serve(app, options): Promise<RunningServer> }`.
- `bunEngine()`: returns the native `HttpEngine`, named `"bun"`.

Importing the subpath starts no server and opens no port.

## Dependencies

None. It uses only the Bun global.

## Contracts

`HttpApp` and `HttpEngine` live in `contracts.ts`, which has no imports. Every engine follows rules E1 to E8 of spec 0003:

- It hands `app.fetch` the standard `Request` it received and returns the app's `Response` unchanged, streams included.
- It never sees routes.
- When `app.fetch` throws, rejects, or resolves to something that is not a `Response`, it answers `500`, `text/plain`, body `Internal Server Error`, writes the error to `console.error`, and keeps serving.
- `stop()` refuses new connections, waits for requests in flight, then resolves. Calling it twice is safe.
- A port that is not an integer from 0 to 65535 rejects with a `RangeError`; a taken port rejects with the host's error. Nothing is left listening.
- Serving reads no environment variable or config file, and an engine factory holds no state.

Known host default of the native engine: Bun closes a connection that sends or receives nothing for 10 seconds (its `idleTimeout`), so a handler or stream that stays silent longer than that is cut off, in every `NODE_ENV`. The engine leaves that default in place until scope 007 adds timeouts on purpose (and scope 009 adds Server Sent Events, which will need it raised).

No fake ships for the engine: the portless path is `app.fetch` itself. The test asset is the conformance suite `httpEngineConformance` in `ala-js/testing`.

## Testing requirements

`packages/ala-js/tests/conformance/bun-engine.test.ts` runs `httpEngineConformance` against `bunEngine`. Every new engine, inside `ala-js` or in an adapter package, runs the same suite and passes it unchanged. `bun run outside-view` checks that the built `dist/http/*.d.ts` names no vendor type.

## Compatibility policy

The contract types are public API. Adding an optional member is a minor change; removing or narrowing one is breaking and needs a migration note. Scope 007 adds a forced stop with a timeout as an optional argument to `stop()`, and scope 009 adds Server Sent Events and cancellation checks to the suite, without breaking these signatures.
