Tier: 1

# core

The kernel folder: the Bun version floor, modules, the app, and `serve`.

## Responsibility

Decides whether the current runtime can run Ala, builds an app from modules, and serves it with a graceful stop. Each module's `setup` receives its dependencies as one plain argument (spec 0003, rules W1 to W7). The optional container (`ala-js/container`, spec 0005) computes `provide` and can be passed as `scopes`; scope 007 adds providers and the lifecycle, and 008 the module contracts.

## Public API

Re-exported from the root export `ala-js`:

- `MIN_BUN_VERSION`: the string `"1.4.5"`.
- `assertSupportedRuntime()`: throws an `Error` with a reason when the runtime is not Bun, or is older than `MIN_BUN_VERSION`. App boot (scope 007) and the CLI entry (scope 014) call it first.

- `defineModule({ name, setup })`: an identity function that keeps the type of what `setup` needs.
- `createApp({ modules, provide, scopes, scopeMetadata, logger })`: calls each `setup` once, in list order, with a guarded view of `provide`, and returns an `App` (`fetch` plus `stop()`). `scopes` (any `ScopeOpener`, such as a built container) gives each matched request its own scope, and `scopeMetadata(request)` replaces the default `{ requestId }` metadata. `app.stop()` runs the module stop hooks in reverse, then `scopes.stop()`, and throws one flat `AggregateError` (`N stop hook(s) failed.`) when any failed. It throws before returning on a repeated module name, a duplicate route, a bad pattern, a route status the kernel cannot send, a `setup` that returns a promise, `scopeMetadata` given without `scopes`, or a key a module needs that `provide` lacks. A missing key is also a type error. Every call returns an independent app. With `logger` (spec 0007), the kernel's unexpected errors go to `logger.error` instead of `console.error`; `createApp` never closes it.
- `serve(app, { port, hostname, engine, signals, logger })`: starts the app on the native engine (or the one given) and resolves to a `RunningApp` (`url` plus `stop()`). Unless `signals` is `false`, the first `SIGINT` or `SIGTERM` stops the listener, then the app's stop hooks in reverse module order, then exits with code 0 (1 if a step failed); a second signal exits at once with code 1. It prints nothing and reads no environment variable. With `logger` (spec 0007), each stop failure after a signal is `logger.error("Stop step failed.", { error })`, the logger is flushed before the process exits, and the default engine gets the same logger.
- Types: `App`, `Module`, `ModuleSetupResult`, `ModuleNeeds`, `CreateAppOptions`, `ServeAppOptions`, `RunningApp`.

`unsupportedRuntimeReason` in `runtime.ts` and the guard view in `app.ts` are internal.

## Dependencies

- `http`: the kernel and the native engine that `createApp` and `serve` build on.
- `logging`: the `Logger` type only, through `import type` (boundary rule 26), so nothing from `logging` loads at run time.

## Contracts

None of its own. `App` is an `HttpApp` from `http`, so any engine can serve it.

## Testing requirements

`runtime.test.ts` covers the reason function: the floor version is accepted, an older version gives the upgrade message, and a missing version gives the "not Bun" message. `app.test.ts` covers setup order, independence, the boot errors, the guard view, and stop hooks. `scopes.test.ts` covers a scope per request, metadata, dispose after the handler, the stop order, and an app without scopes, using the real container (a test may import it; non test files may not, boundary rule 25). `app.types.test.ts` pins the typing of a missing dependency with `@ts-expect-error`, each paired with the runtime message, so it must pass under both `bun check` and `bun test`. `serve.test.ts` covers the listener and stop rules without exiting; `tests/shutdown.test.ts` spawns a fixture app to cover the signal paths.

## Compatibility policy

The floor rises only through an update to spec 0001. The messages are part of the user facing behavior; change them only with a changelog entry. The module, app, and `serve` signatures are public API, first sliced by spec 0004; scopes 004, 007, and 008 may still change them before the first release, with a migration note for the reference app.
