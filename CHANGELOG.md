# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- The Ala workspace: a private Bun workspace root (`ala-workspace`) with a shared catalog for `typescript` and `@types/bun`, a strict shared TypeScript baseline, and the MIT license (see spec 0001).
- The `ala-js` package (version `0.0.0`). It ships TypeScript source for Bun plus `.d.ts` declarations built with `bun run build`, and exposes `MIN_BUN_VERSION` and `assertSupportedRuntime()` from the root export.
- A Bun version floor of 1.4.5. `assertSupportedRuntime()` throws a clear message when the runtime is older than 1.4.5 or is not Bun.
- The `create-ala` initializer stub behind `bun create ala`. Until Ala is released, it prints a notice and exits with code 1.
- `bun run outside-view`, a check that packs `ala-js`, installs it into a throwaway app, and proves the app runs, passes a strict `bun check`, and compiles to a working executable.
- Formatting with the built in `bun fmt`, configured in a root `bunfig.toml` (width 100). Markdown and `docs/` are left out (see spec 0002).
- Lint with oxlint, pinned to `1.96.0` in the catalog. `bun run lint` (and `bun lint` on Bun 1.4.5) fails on any finding, warnings included, and catches `any` and import cycles, even cycles made only of `import type`.
- `bun run boundaries`, a boundary check with no dependency that enforces the dependency rules of spec 0001 by number: for example, `ala-js` importing `elysia` or `@ala-js/elysia` fails under rule 2. It also checks folder tiers, cycles, the six README facts, and that tests use only `bun:test`.
- `bun run gate`, one command that runs format, lint, boundaries, type checks, tests, and the build in that order and stops at the first failure.
- A GitHub Actions workflow that runs format, lint, and boundaries on Bun 1.4.5, and type checks, tests, the build, and the outside view on Bun 1.4.5 and the latest stable Bun.
- The HTTP boundary in `ala-js/http` (see spec 0003): the types `HttpApp` (anything with `fetch(request)` that returns a `Response`), `HttpEngine`, `ServeOptions`, and `RunningServer`, which name only Web standard types, so the HTTP engine stays replaceable.
- `bunEngine()`, the native engine. It serves an app on a port (`0` picks a free one and `url` reports it), hands the app the standard `Request`, and returns its `Response` unchanged, streams included. When the app throws, rejects, or returns something that is not a `Response`, it answers a bare `500` `Internal Server Error` without any error detail and keeps serving. `stop()` refuses new connections and lets requests in flight finish. A bad port rejects with a `RangeError`, and a taken port rejects too.
- `httpEngineConformance(label, createEngine)` in `ala-js/testing`, a `bun:test` suite that any engine runs to prove it follows the contract. Import that subpath from test files only.
- Boundary rule 24: among tier 1 folders of `ala-js`, only `core` may import `http`.
- The container in `ala-js/container` (see spec 0005), an optional way to compute the `provide` record you pass to `createApp`. You make a typed token with `token<T>()(name)`, bind it with `createContainer().singleton()`, `.transient()`, or `.scoped()` to a factory that lists the tokens it needs, and call `build()`. There is no reflection, no decorator, and no type metadata. An app that does not import the subpath loads none of it.
- Three lifetimes. A singleton is made once per `build()`, in the order you bound it after the singletons it needs, and its factory may be async. A transient is a fresh value on every use. A scoped value is made once per scope, on first use. Transient and scoped factories must be synchronous: a promise is a type error and, at run time, a `ContainerError`.
- A graph check that runs before any factory does. `build()` rejects with a `ContainerError` that names the token or the full path for a missing binding, a cycle, or a singleton or transient that reaches a scoped binding. Messages carry token names only, never a bound value.
- Lifecycle hooks: a `dispose` hook on a singleton or scoped binding. `stop()` and `scope.dispose()` run the hooks in reverse creation order, keep going past a failed hook, are safe to call twice, and throw one `AggregateError` when any hook fails. When a factory fails during `build()`, the singletons already made are disposed and the error says `Building "x" failed.` with the original error as `cause`.
- `.override(Token, ...)` replaces a bound token's factory for tests and fakes, keeping its lifetime and its place in the creation order.
- Request scopes. `createApp({ scopes: built })` opens one scope for every matched request and disposes it after the response, and handlers read scoped values with `context.scope.get(Token)`. Each scope carries read only metadata (by default `{ requestId }`, or what your `scopeMetadata(request)` returns), which code inside the request reads with `scopeMetadata()` and scoped factories receive through `scopeMetadataToken`. Two requests paused at the same `await` never see each other's scoped state. Passing `scopeMetadata` without `scopes` is an error at boot.
- The scope contract in `ala-js/http`: `ScopeOpener`, `RequestScope`, and `ScopeToken`, plus `KernelOptions` for the new second argument of `createKernel`. A built container meets `ScopeOpener` by shape, so `core` and `http` never import the container.
- Boundary rule 25: `core` and `http` never import the `container` folder.

### Changed
- `bun run outside-view` now also imports `ala-js/http` and `ala-js/testing` from the throwaway app, serves and fetches one request on a free port, and fails when a built `dist/http` declaration names a vendor type. Each step has a 30 second timeout.
- `app.stop()` now stops `scopes` after the module stop hooks, and its `AggregateError` message reads `N stop hook(s) failed.` instead of `N module stop hook(s) failed.`.
- `bun run outside-view` now builds the throwaway app's `provide` and `scopes` from `ala-js/container`, and its handler reads a scoped value (see spec 0005).
- Type checks are stricter: `exactOptionalPropertyTypes`, `noImplicitReturns`, `noUnusedLocals`, and `noUnusedParameters` are on, and `bun check` now covers `scripts/` too (see spec 0002).
