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

### Changed
- `bun run outside-view` now also imports `ala-js/http` and `ala-js/testing` from the throwaway app, serves and fetches one request on a free port, and fails when a built `dist/http` declaration names a vendor type. Each step has a 30 second timeout.
- Type checks are stricter: `exactOptionalPropertyTypes`, `noImplicitReturns`, `noUnusedLocals`, and `noUnusedParameters` are on, and `bun check` now covers `scripts/` too (see spec 0002).
