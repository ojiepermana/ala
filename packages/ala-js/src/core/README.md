Tier: 1

# core

The kernel folder: the Bun version floor, modules, providers, the app, `bootApp`, and `serve`.

## Responsibility

Decides whether the current runtime can run Ala, boots an app from providers and modules, and serves it with a bounded graceful stop. Each module's and provider's `setup` receives its dependencies as one plain argument (spec 0003, rules W1 to W7). Providers (spec 0008) add infrastructure in list order; the optional container (`ala-js/container`, spec 0005) joins as one provider through `containerProvider`. Scope 008 adds the module contracts.

## Public API

Re-exported from the root export `ala-js`:

- `MIN_BUN_VERSION`: the string `"1.4.5"`.
- `assertSupportedRuntime()`: throws an `Error` with a reason when the runtime is not Bun, or is older than `MIN_BUN_VERSION`. App boot (scope 007) and the CLI entry (scope 014) call it first.

- `defineModule({ name, setup })`: an identity function that keeps the type of what `setup` needs.
- `createApp({ modules, provide, scopes, scopeMetadata, logger })`: calls each `setup` once, in list order, with a guarded view of `provide`, and returns an `App` (`fetch` plus `stop()`). `scopes` (any `ScopeOpener`, such as a built container) gives each matched request its own scope, and `scopeMetadata(request)` replaces the default `{ requestId }` metadata. `app.stop()` runs the module stop hooks in reverse, then `scopes.stop()`, and throws one flat `AggregateError` (`N stop hook(s) failed.`) when any failed. It throws before returning on a repeated module name, a duplicate route, a bad pattern, a route status the kernel cannot send, a `setup` that returns a promise, `scopeMetadata` given without `scopes`, or a key a module needs that `provide` lacks. A missing key is also a type error. Every call returns an independent app. With `logger` (spec 0007), the kernel's unexpected errors go to `logger.error` instead of `console.error`; `createApp` never closes it.
- `serve(app, { port, hostname, engine, signals, logger, stopTimeout })`: starts the app on the native engine (or the one given) and resolves to a `RunningApp` (`url` plus `stop()`). Unless `signals` is `false`, the first `SIGINT` or `SIGTERM` stops the listener, then the app's stop hooks in reverse module order, then exits with code 0 (1 if a step failed); a second signal exits at once with code 1. It prints nothing and reads no environment variable. With `logger` (spec 0007), each stop failure after a signal is `logger.error("Stop step failed.", { error })`, the logger is flushed before the process exits, and the default engine gets the same logger. Since spec 0008 the logger defaults to `app.logger`, and a booted app (`ownsLogger: true`) records its own stop failures, so `serve` records only a listener failure for it. For such an app `serve` also skips its final flush, because `app.stop()` already flushed and closed that logger, and a timeout that fires while the app is closing its logger goes to console.error instead. `stopTimeout` (milliseconds, default `10000`, at most `2147483647`, or `false`) bounds a signal driven shutdown, including the final flush: when it runs out, `serve` records `Shutdown timed out.` with `{ timeoutMs, step }`, waits at most 1000 ms for the flush, and exits with code 1. A bad value throws before listening. `running.stop()` called by code has no limit.
- `defineProvider({ name, setup })` (spec 0008): an identity function that keeps the types of what `setup` needs and adds, and the literal name. `setup` may be async and returns `{ provide?, scopes?, stop? }`; `{}` is valid. No class, base class, decorator, or token.
- `bootApp({ providers, modules, logger, provide, scopeMetadata })` (spec 0008): awaits each provider's `setup` once, in list order, with a guarded frozen view of `provide`, `logger`, and what earlier providers added, then calls `createApp` with the full record. A missing key stops boot with `Provider "<name>" needs "<key>", but neither provide nor an earlier provider adds it.`; the other boot errors are listed in spec 0008. On any boot error it runs the stop hooks collected so far in reverse, leaves the logger open, and rejects (an `AggregateError` when cleanup fails too). The resolved app has `logger`, `ownsLogger: true`, and a `stop()` that runs the module hooks in reverse, then the provider hooks in reverse, records each failure with `logger.error("Stop step failed.", { step, error })`, closes the logger last, and throws one `AggregateError` (`N stop step(s) failed.`). The types check `provide` through `BootNeeds`: a key a provider reads that only a later provider adds is a compile error that says to reorder the providers.
- `App` gains `logger`, `ownsLogger`, and `stopStep` (the label of the stop step now running) in spec 0008, all optional.
- Types: `App`, `Module`, `ModuleSetupResult`, `ModuleNeeds`, `CreateAppOptions`, `Provider`, `ProviderSetupResult`, `BootAppOptions`, `BootNeeds`, `ServeAppOptions`, `RunningApp`.

`unsupportedRuntimeReason` in `runtime.ts`, the guard view in `guard.ts`, and `buildApp` in `app.ts` are internal.

## Dependencies

- `http`: the kernel and the native engine that `createApp` and `serve` build on.
- `support`: `isPlainObject`, which checks a provider's result.
- `logging`: the `Logger` type only, through `import type` (boundary rule 26), so nothing from `logging` loads at run time.

## Contracts

None of its own. `App` is an `HttpApp` from `http`, so any engine can serve it.

## Testing requirements

`runtime.test.ts` covers the reason function: the floor version is accepted, an older version gives the upgrade message, and a missing version gives the "not Bun" message. `app.test.ts` covers setup order, independence, the boot errors, the guard view, and stop hooks. `scopes.test.ts` covers a scope per request, metadata, dispose after the handler, the stop order, and an app without scopes, using the real container (a test may import it; non test files may not, boundary rule 25). `app.types.test.ts` pins the typing of a missing dependency with `@ts-expect-error`, each paired with the runtime message, so it must pass under both `bun check` and `bun test`. `boot.test.ts` covers provider order, the guard, every boot error, cleanup of a failed boot, the stop order, and the logger hand off; `boot.types.test.ts` pins `BootNeeds`. `serve.test.ts` covers the listener and stop rules without exiting; `tests/shutdown.test.ts` spawns a fixture app to cover the signal paths.

## Compatibility policy

The floor rises only through an update to spec 0001. The messages are part of the user facing behavior; change them only with a changelog entry. The module, provider, app, `bootApp`, and `serve` signatures are public API, first sliced by spec 0004; scopes 004, 007, and 008 may still change them before the first release, with a migration note for the reference app.
