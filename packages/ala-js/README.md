# ala-js

Ala is an application framework for Bun and TypeScript with a Laravel style developer experience. `ala-js` is the main package: every capability that needs no npm library lives here, behind its own subpath. Ala is not released yet.

## Responsibility

Holds the framework kernel and every capability that runs on Bun's native APIs. Each capability is a responsibility folder under `src/` with its own README. A capability that needs an npm library ships as a separate `@ala-js/*` package instead (see spec 0001).

## Public API

Each public subpath is listed by hand in `exports`. Anything not listed is private.

| Subpath | Exports |
|---|---|
| `ala-js` | `MIN_BUN_VERSION`, `assertSupportedRuntime`, `createApp`, `defineModule`, `serve`, and their types (from `src/core/`) |
| `ala-js/container` | `token`, `createContainer`, `scopeMetadata`, `scopeMetadataToken`, `ContainerError`, and their types (from `src/container/`). Optional: an app that never imports it loads none of it. |
| `ala-js/http` | The types `HttpApp`, `HttpEngine`, `ServeOptions`, `RunningServer`, `Route`, `RouteContext`, `Handler`, `HttpMethod`, `PathParams`, `StandardSchemaV1`, `ScopeToken`, `RequestScope`, `ScopeOpener`, `KernelOptions`, plus `bunEngine()`, `createKernel()`, and `HttpError` (from `src/http/`) |
| `ala-js/routing` | `get` and `post`, which declare plain route records (from `src/routing/`) |
| `ala-js/testing` | `httpEngineConformance(label, createEngine)` (from `src/testing/`). It imports `bun:test`, so import it from test files only. |

## Dependencies

None at runtime. `typescript` and `@types/bun` are dev dependencies, used only to type check and to write `dist/*.d.ts`. Files import only relative paths, `bun`, `bun:*`, and `node:*` modules.

## Contracts

Each capability exports its own contract types from its own folder, together with a deterministic fake (or a stated reason none is needed) and a conformance suite in `ala-js/testing`. The first is the HTTP boundary in `ala-js/http`: `HttpApp` and `HttpEngine`, checked by `httpEngineConformance` (spec 0003).

## Testing requirements

A `*.test.ts` file sits next to the source it covers and runs with `bun test`. A `tests/` folder holds conformance runs and tests that span folders. Tests are never published. `bun run outside-view` from the repository root checks the packed package the way an outside app sees it.

## Compatibility policy

Runs on Bun 1.4.5 or newer only (`engines.bun`, enforced by `assertSupportedRuntime`). Node.js fails at import with `ERR_PACKAGE_PATH_NOT_EXPORTED`. The package is `0.0.0` until the first public release (`0.1.0`), and releases on one shared version with every `@ala-js/*` package and `create-ala`. Before 1.0, a breaking change raises the minor version and ships with a migration note.
