# 0008. Application lifecycle and providers: `defineProvider`, `bootApp`, and a bounded shutdown

**Date**: 2026-12-06
**Status**: In Progress

## Summary

A provider is a plain record with a name and a `setup` function that receives what it needs and returns the values it adds, plus an optional `stop`. A new async function, `bootApp`, runs the providers in the order you list them, hands the collected values to the unchanged `createApp`, and cleans up if any step fails. The app then stops in one path: modules in reverse, providers in reverse, the logger last. `serve` gains a shutdown time limit of 10 seconds, so a hung stop hook can no longer hold the process forever.

## Requirements

**User stories**:

- As an app author, I want to write a database or mail provider as one small function so that I can add infrastructure without learning a class or a container.
- As an app author, I want startup to stop with a clear message when a provider is missing something so that I do not debug a half started app.
- As an operator, I want the app to finish requests in flight, release resources in reverse order, and exit within a known time so that deploys are predictable.
- As a test author, I want to swap one provider for a fake so that tests stay isolated and run side by side.

**Acceptance criteria** (the contract):

- **AC-1 (shape)**: `defineProvider({ name, setup })` returns its argument and keeps the types of what `setup` needs and adds. `setup` may be synchronous or async. It returns an object with the optional keys `provide`, `scopes`, and `stop`. No class, base class, decorator, or token is involved.
- **AC-2 (order)**: `bootApp` calls each provider's `setup` exactly once, in list order, and awaits it before the next one starts. Each `setup` receives a frozen record holding the `provide` option, the `logger` key, and every key added by earlier providers. After the last provider, `bootApp` calls `createApp` with the full record, so a module's `setup` can read any of those keys.
- **AC-3 (missing dependency at run time)**: when a provider's `setup` reads a key that is not in its record, boot stops with `Provider "<name>" needs "<key>", but neither provide nor an earlier provider adds it.` No later provider runs. The guard stays active until the `setup` promise settles. This error is thrown as written, not wrapped as a setup failure.
- **AC-4 (missing dependency in the types)**: a `bootApp` call whose `provide` lacks a key that a provider reads and no earlier provider adds, or that a module reads and no provider adds, is a compile error on `provide`. A key that a provider reads and a later provider adds is a compile error whose type text says `added later by provider "<name>", reorder the providers`, so it does not ask you to put the key in `provide`. The key `logger` is never required in `provide`. A bare `Provider` and a provider list that is not a tuple count as needing nothing, as `ModuleNeeds` treats modules. What an `async setup` adds is inferred the same as a synchronous one. A type test pins all of this.
- **AC-5 (bad registration)**: each of these stops boot with the message in the [error table](#errors): two providers with one name, a provider that adds a key already present, a second provider that returns `scopes`, a `setup` that returns something other than a plain object, a `provide` in a result that is not a plain object, a `stop` that is not a function, a `scopes` without a `scope` method, and `scopeMetadata` given when no provider returns `scopes`. Unknown keys in a result are ignored.
- **AC-6 (failed boot cleans up)**: when a provider's `setup` throws or rejects, when its result is invalid, or when `createApp` throws, `bootApp` runs the `stop` hooks collected so far in reverse order (including the hook of a provider whose result was invalid), does not close the logger, and rejects with the error from the table. When a cleanup hook also fails, it rejects with an `AggregateError` whose first error is the boot error. A cleanup failure that is itself an `AggregateError` is flattened one level, as `createApp` does today.
- **AC-7 (no side effects on import)**: importing a file that calls `defineProvider` runs no `setup`. `bootApp` opens no port and reads no environment variable.
- **AC-8 (stop order)**: `app.stop()` on a booted app runs the module `stop` hooks in reverse module order, then the provider `stop` hooks in reverse provider order, then `logger.close()`. Every step runs even when an earlier one fails. Failures are collected in run order, with a nested `AggregateError` flattened one level. Before it closes the logger, the app records each failure with `logger.error("Stop step failed.", { step, error })`. It then throws one `AggregateError` with the message `<n> stop step(s) failed.` A second call returns the same promise.
- **AC-9 (container as a provider)**: `containerProvider(name, build)` from `ala-js/container` returns a provider whose `setup` awaits `build(needs).build()` and returns the built `provide`, the built container as `scopes`, and a `stop` that calls `built.stop()`. The kernel opens one scope per matched request as before. The container is stopped exactly once, at its position in the reverse provider order. A `ContainerError` from `build()` surfaces through AC-6.
- **AC-10 (one logger hand off)**: `logger` is a required option of `bootApp`. `bootApp` adds it to the record as `logger`, passes it to the kernel, and exposes it as `app.logger` with `app.ownsLogger` set to `true`. `serve` uses `options.logger ?? app.logger`. `serve` records a listener stop failure when it happens, and records the failures of `app.stop()` itself only when `app.ownsLogger` is not `true`, so no failure is written twice or after the logger closed. `createApp` also sets `app.logger` from its own option, and still does not close it. `core` still loads nothing from `logging` at run time (spec 0007, AC-16, and boundary rule 26).
- **AC-11 (bounded shutdown)**: `serve` takes `stopTimeout`, in milliseconds, default `10000`. It starts on the first stop signal. If the shutdown has not finished when it fires, `serve` records `Shutdown timed out.` with `{ timeoutMs, step }` where `step` names the step still running, waits at most 1000 ms for `logger.flush()`, and exits with code 1. `stopTimeout: false` turns it off. Any other value that is not a positive finite number of at most 2147483647 makes `serve` throw before it listens. The timer covers the whole signal path, including the final log flush: it is cleared only just before `process.exit`, and one flag makes sure only the first path to finish (the normal one or the timeout) exits. `running.stop()` called by code has no time limit.
- **AC-12 (nothing existing breaks)**: `createApp` stays synchronous with the same options. On the first `SIGINT` or `SIGTERM` a request in flight still receives its full response and a clean stop exits 0. A stop failure exits 1 after it is logged and flushed. A second signal exits 1 at once. All tests that exist today pass, changed only as the [table of changed tests](#existing-tests-that-change) lists.
- **AC-13 (reference app)**: the reference app boots through `bootApp` with two providers in this order: `auditLog` (a plain provider with an async `setup`), then `wiring` (the container, which needs `auditLog`). A test replaces the `auditLog` provider with a fake and asserts on that same object. `app.stop()` closes the employee store, then the audit log, then the logger. `main.ts` passes the logger once, and reports a startup failure that happens after the logger exists through `logger.fatal`. When `serve` fails after a good boot (for example a taken port), `main.ts` awaits `app.stop()` before it exits, so every provider hook still runs.
- **AC-14 (package facts)**: the `core` and `container` READMEs list the new public names, `bun run outside-view` imports `bootApp`, `defineProvider`, and `containerProvider` from the packed package, and `bun run gate` exits 0.

## Decision

**Chosen option**: Option 1: plain provider records run in list order by a new async `bootApp`.

A provider is `{ name, setup }`. `bootApp` runs providers in list order to fill the record that `createApp` receives, owns cleanup and the logger, and `serve` bounds the shutdown with one deadline.

## Rationale

Reasoning and options: see [rationale.md](./rationale.md).

## Feature design

### Where the code lands

| Piece | File | Exported from |
|---|---|---|
| `Provider`, `ProviderSetupResult`, `defineProvider` | `packages/ala-js/src/core/provider.ts` | `ala-js` |
| `bootApp`, `BootAppOptions`, `BootNeeds` | `packages/ala-js/src/core/boot.ts` | `ala-js` |
| The guard view, shared by modules and providers | `packages/ala-js/src/core/guard.ts` (moved out of `app.ts`) | internal |
| `App.logger`, `App.ownsLogger`, `App.stopStep` | `packages/ala-js/src/core/app.ts` | `ala-js` |
| `isPlainObject`, moved from the private copy in `http/kernel.ts` | `packages/ala-js/src/support/` | `support` (internal use by `core` and `http`) |
| `stopTimeout`, the logger default | `packages/ala-js/src/core/serve.ts` | `ala-js` |
| `containerProvider` | `packages/ala-js/src/container/provider.ts` | `ala-js/container` |
| `auditLogProvider` | `apps/reference/audit.ts` | the reference app |

`container` imports only the `Provider` type from `core`. Both folders are tier 1, so the tier rule allows it. `core` still never imports `container` (boundary rule 25), and still imports only types from `logging` (rule 26).

### Data model

There is no persisted data. The values in memory:

| Value | Fields | Notes |
|---|---|---|
| Provider | `name: string`, `setup(needs)` | One per name in a `bootApp` call. |
| Setup result | `provide?: object`, `scopes?: ScopeOpener`, `stop?: () => void \| Promise<void>` | `{}` is valid. |
| Boot record | initial `provide` keys, `logger`, keys added by providers | Each provider sees a frozen copy of the record as it stands before its turn. Each key remembers its source for error messages. |
| Stop list | `{ label, run }` in creation order | Labels: `module "<name>"`, `provider "<name>"`, `scopes`, `logger`. |

### State transitions

A booted app: `booting` → `running` → `stopping` → `stopped`.

- `booting` → `running`: `bootApp` resolves.
- `booting` → failed: `bootApp` rejects after cleanup. No app exists.
- `running` → `stopping`: the first `app.stop()` call.
- `stopping` → `stopped`: every stop step has settled. A later `app.stop()` returns the same promise.

A request that reaches `app.fetch` after `app.stop()` behaves as today (spec 0005: a scoped app answers `500`). This spec does not change that.

### Public surface

```ts
// ala-js (core/provider.ts)
export interface ProviderSetupResult<Adds extends object = {}> {
  /** The named values this provider adds. */
  readonly provide?: Adds | undefined;
  /** Opens one scope per matched request. At most one provider in an app returns it. */
  readonly scopes?: ScopeOpener | undefined;
  /** Runs once at shutdown, or during cleanup of a failed boot. Hooks run in reverse provider order. */
  readonly stop?: (() => void | Promise<void>) | undefined;
}

export interface Provider<Needs extends object = never, Adds extends object = {}> {
  readonly name: string;
  readonly setup: (
    needs: Needs,
  ) => ProviderSetupResult<Adds> | Promise<ProviderSetupResult<Adds>>;
}

/** An identity function that keeps the types of what `setup` needs and adds. */
export function defineProvider<Needs extends object = {}, Adds extends object = {}>(
  provider: Provider<Needs, Adds>,
): Provider<NoInfer<Needs>, Adds>;

// ala-js (core/boot.ts)
export type BootAppOptions<Providers, Modules> = {
  readonly providers: Providers;
  readonly modules: Modules;
  /** Required. Added to the record as `logger`. `app.stop()` closes it last. */
  readonly logger: Logger;
  /** As in `createApp`. Needs a provider that returns `scopes`. */
  readonly scopeMetadata?: ((request: Request) => Record<string, unknown>) | undefined;
} & ( /* `provide` is optional when BootNeeds is empty, required otherwise, as in createApp */ );

export function bootApp<
  const Providers extends readonly Provider<never, object>[],
  const Modules extends readonly Module<never>[],
>(options: BootAppOptions<Providers, Modules>): Promise<App>;

// ala-js (core/app.ts), three additions
export interface App extends HttpApp {
  stop(): Promise<void>;
  /** The logger the app was given, if any. */
  readonly logger?: Logger | undefined;
  /** True when `stop()` records its own failures and closes the logger (a booted app). */
  readonly ownsLogger?: boolean | undefined;
  /** The label of the stop step now running, or undefined when none is. */
  readonly stopStep?: string | undefined;
}

// ala-js (core/serve.ts), one addition
export interface ServeAppOptions {
  /** Milliseconds a signal driven shutdown may take, at most 2147483647. Default 10000. `false` turns the limit off. */
  readonly stopTimeout?: number | false | undefined;
}

// ala-js/container (container/provider.ts)
export function containerProvider<Needs extends object, Provide extends object>(
  name: string,
  build: (needs: Needs) => { build(): Promise<BuiltContainer<Provide>> },
): Provider<Needs, Provide>;
```

`BootNeeds<Providers, Modules>` is the type of `provide`. It holds, for each provider in order, the keys its `Needs` names that no provider's `Adds` names, plus the keys `ModuleNeeds<Modules>` names that no provider's `Adds` names, minus `logger`. A key that a provider needs and only a later provider adds is typed as the message string from AC-4, which no real value satisfies. A provider with erased needs (`never`) and a list that is not a tuple contribute nothing. `Adds` is read from `setup`'s return type after unwrapping a promise. `provide` may hold extra keys.

### How `bootApp` works

1. Check that provider names are unique.
2. Start the record with the own keys of `provide` (source `provide`). If it has a `logger` key, throw the same key error with the source `the logger option`. Add `logger` from the option. If `scopeMetadata` is given, remember to check in step 4 that a provider returned `scopes`.
3. For each provider, in list order:
   1. Make a guard view over a frozen copy of the record. Reading a missing string key throws the AC-3 error. The keys `then` and `toJSON` are not guarded, as in `createApp`.
   2. `await provider.setup(view)`. Release the guard when it settles. The guard remembers the error object it threw. If `setup` fails with that same object, rethrow it as it is. Any other failure is wrapped in the `failed during setup` error, with `String(cause)` as the cause text when the thrown value is not an `Error`.
   3. Check the result is a plain object (`isPlainObject` from `support`: not an array, not a function, not a class instance). If its `stop` is a function, push `{ label: 'provider "<name>"', run: stop }` to the stop list now, before the remaining checks, so cleanup can run it. A `stop` that is present and not a function is an error.
   4. Check `provide` is a plain object (or absent). For each of its own keys, throw if the record already has it, else add it with this provider as its source.
   5. If the result has `scopes`, throw if it has no `scope` function or if an earlier provider already returned one, else keep it. Other keys in the result are ignored.
4. Call `createApp({ modules, provide: record, scopes: view, scopeMetadata, logger })`. Here `view` is `{ scope: (metadata) => scopes.scope(metadata) }` with no `stop`, so only the provider's own hook stops the scope opener. Without a provider that returned `scopes`, pass none, and throw the `scopeMetadata` error from the table if that option was given. The guard view that `createApp` builds for modules names its caller, so under `bootApp` a missing module key reads `Module "<name>" needs "<key>", but bootApp has no such key from provide or a provider.`
5. Return an app whose `fetch` is the inner app's, whose `logger` is the logger, whose `ownsLogger` is `true`, and whose `stop` runs: the inner `app.stop()` (module hooks in reverse), then the stop list in reverse, then one `logger.error("Stop step failed.", { step, error })` per collected failure, then `logger.close()` under the label `logger`. A failure of `logger.close()` itself is collected but not logged. `step` for a module hook failure is `modules`, because the inner app reports its hooks as one flattened list.

On any throw in steps 3 or 4, run the stop list in reverse, then reject (AC-6). Boot has no time limit: a `setup` or a cleanup hook that never settles holds `bootApp` open. `serve` registers its signal listeners only after boot, so a signal during boot ends the process the default way and no stop hook runs. The logger is not closed, because the caller still needs it to report the failure. `bootApp` takes ownership of the logger only when it resolves.

`app.stopStep` returns the label of the step whose promise is pending. The inner `createApp` sets `module "<name>"` and `scopes` for its own steps, and `bootApp` reads the inner value while the inner stop runs.

### How `serve` bounds the shutdown

- `logger` is `options.logger ?? app.logger`. The default engine receives the same logger.
- On the first signal, when `stopTimeout` is a number, `serve` starts a timer with `setTimeout`. The normal path is: stop the listener, stop the app, record failures, `await logger.flush()`, then clear the timer and exit. The timer therefore also bounds a hung flush.
- One `exiting` flag is set by whichever path reaches its exit first. The other path does nothing once it is set, so the exit code never depends on a race.
- `serve` records a failure of `running.stop()` at once, before it calls `app.stop()`. After `app.stop()` it records that call's failures only when `app.ownsLogger` is not `true`.
- `serve` tracks its own step: `listener` while `running.stop()` is pending, then `app.stopStep ?? "app"` while `app.stop()` is pending.
- When the timer fires: `logger.error("Shutdown timed out.", { timeoutMs, step })`, or without a logger `console.error('Shutdown did not finish in <n> ms. Still running: <step>.')`. Then `await Promise.race([logger.flush(), Bun.sleep(1000)])`, then `process.exit(1)`.
- No connection is force closed and the `HttpEngine` contract does not change. The forced stop that spec 0003 (E5) left to this scope is the process exit.
- A second signal still exits with code 1 at once.

### Errors

Every boot error is a plain `Error`, as elsewhere in `core`. A wrapped error carries the original as `cause`.

| When | Message |
|---|---|
| Two providers share a name | `Two providers are named "<name>".` |
| A provider reads a missing key | `Provider "<name>" needs "<key>", but neither provide nor an earlier provider adds it.` |
| A provider adds a key that exists | `Provider "<name>" adds "<key>", but <source> already added it.` where `<source>` is `provide`, `the logger option`, or `provider "<other>"` |
| `provide` has a `logger` key | `provide adds "logger", but the logger option already added it.` |
| A second provider returns `scopes` | `Provider "<name>" returns scopes, but provider "<other>" already did. An app has one scope opener.` |
| `setup` returns something that is not a plain object | `Provider "<name>" returned nothing usable from setup. Return an object, such as {}.` |
| `stop` in a result is not a function | `Provider "<name>" returned a stop that is not a function.` |
| `scopes` in a result has no `scope` function | `Provider "<name>" returned scopes without a scope function.` |
| `scopeMetadata` is given and no provider returns `scopes` | `bootApp was given scopeMetadata, but no provider returns scopes.` |
| `provide` in a result is not a plain object | `Provider "<name>" returned a provide that is not a plain object.` |
| `setup` throws or rejects with anything but the guard's own error | `Provider "<name>" failed during setup: <cause message>`, where the cause message is `cause.message` for an `Error` and `String(cause)` otherwise |
| Cleanup also fails | `AggregateError`, message `<boot error message> Cleanup failed too.`, errors `[bootError, ...cleanupFailures]` |
| A stop step fails | `AggregateError`, message `<n> stop step(s) failed.` |
| Bad `stopTimeout` | `stopTimeout must be false or a positive number of milliseconds, at most 2147483647.` |

Only the `failed during setup` row wraps another error. Every other row is thrown as written, and a `createApp` error is rethrown unchanged. The source `the logger option` is always correct, because the option is required.

### The reference app

```ts
// apps/reference/audit.ts
export const auditLogProvider = defineProvider({
  name: "auditLog",
  async setup() {
    const auditLog = memoryAuditLog();
    return { provide: { auditLog }, stop: () => auditLog.close() };
  },
});

// apps/reference/wiring.ts: takes what it closes over as a plain argument
export function wiring(auditLog: AuditLog) { /* createContainer()... */ }

// apps/reference/app.ts
export async function createReferenceApp(options?: {
  readonly logger?: Logger | undefined;        // default createLogger({ sinks: [], context: scopeMetadata })
  readonly auditLog?: Provider<{}, { auditLog: AuditLog }> | undefined; // default auditLogProvider
  readonly configure?: ((builder: Wiring) => Wiring) | undefined;
  readonly scopeMetadata?: ((request: Request) => Record<string, unknown>) | undefined;
}): Promise<App> {
  return bootApp({
    logger,
    scopeMetadata: options?.scopeMetadata,
    providers: [
      options?.auditLog ?? auditLogProvider,
      containerProvider("wiring", ({ auditLog }: { auditLog: AuditLog }) =>
        configure(wiring(auditLog)),
      ),
    ],
    modules: [employee],
  });
}
```

- `wiring.ts` drops `LoggerToken` and `AuditLogToken`. The scoped `AuditTrailToken` needs only `scopeMetadataToken` and closes over `auditLog`. `audit.ts` no longer exports `AuditLogToken`. The container still binds `IdMaker`, `Employees`, and `AuditTrailToken`.
- The hand written cleanup in `app.ts` (the `try` around `createApp`) goes away. `bootApp` does it.
- `main.ts` keeps the config load with `console.error` (no logger exists yet). After the logger exists there are two steps. If `createReferenceApp({ logger })` fails, it calls `logger.fatal("Startup failed.", { error })`, awaits `logger.close()`, and exits 1. If `serve(app, config.http)` fails, it calls `logger.fatal("Startup failed.", { error })`, awaits `app.stop()` (which runs every hook and closes the logger, and whose own rejection is ignored here because the app already logged it), and exits 1. `serve` gets no `logger` option.
- The signer (follow up of spec 0006): a signer is built by a provider from config, `signing` needing `{ config }` and adding `{ signer }`. It is not built in this scope, because no reference module signs anything until scope 021 or 022.

### Value sourcing

| Action | Value produced | Source |
|---|---|---|
| `bootApp` | The record a provider sees | `provide` option, the `logger` option, results of earlier providers |
| `bootApp` | `<source>` in the same key error | The source stored with each key when it was added |
| `bootApp` | `scopes` for the kernel | The one provider result that has `scopes` |
| `app.stop()` | Stop order | The stop list, in the order `bootApp` pushed entries, reversed |
| `app.stopStep` | The step label | The label of the stop list entry now awaited, or the inner app's `stopStep` |
| `serve` | The logger | `options.logger`, else `app.logger` |
| `serve` | `timeoutMs` | `options.stopTimeout`, default `10000` |
| `serve` | `step` in the timeout record | `listener`, or `app.stopStep ?? "app"`, or `flush` while the final flush is pending |
| `app.stop()` | `step` in a stop failure record | The label of the stop list entry that failed, or `modules` for a failure from the inner app |
| `serve` | The exit code | 0 for a clean stop, 1 for a stop failure, a timeout, or a second signal |
| `main.ts` | The logger | `createLogger` from `config.log`, as today |

### Key invariants

- A provider's `setup` runs at most once per `bootApp` call, and never on import.
- A provider never sees a key added by a later provider.
- No key in the record is ever overwritten.
- Every `stop` hook that `bootApp` received runs exactly once: in cleanup when boot fails, in `app.stop()` otherwise.
- The logger is closed only by a booted app's `stop()`, and only after every other step.
- Modules and services still see plain values only (spec 0003, W2 and W5).
- Each `bootApp` call builds an independent app (W6). Nothing is stored in module level state.

### Security model

There is no user facing surface, so there is no authorization rule. Two points matter:

- Error messages print provider names and key names, never values. A wrapped setup failure repeats the cause's message, so a provider must not put a secret in an error message. Config secrets are already wrapped (spec 0006) and print as `[redacted]`.
- The timeout record holds only the step label and the limit.

### Configuration required

None. `stopTimeout` is a code option of `serve`. This scope adds no environment variable.

### Critical test scenarios

- Happy path: three fake providers where the third needs keys from the first two, plus a module that reads a provider key. Setup order, the values seen, and one `fetch`. Verifies **AC-1**, **AC-2**.
- Async order: the first provider's `setup` resolves late, and the second must not start before it. Verifies **AC-2**.
- Missing key: a provider reads a key no one adds, also after an `await`. The message, no later setup call, earlier hooks stopped in reverse. Verifies **AC-3**, **AC-6**.
- Types: `bootApp` calls with a missing key, a key supplied by a later provider, and a module key no provider adds each fail to compile. A call that needs only `logger` compiles without `provide`. Verifies **AC-4**.
- Registration errors: one test per row of the error table. Verifies **AC-5**.
- Failed boot: a rejecting third provider, an invalid result that carries a `stop`, a `createApp` error (duplicate module name), and a failing cleanup hook. The logger's sink is not closed. Verifies **AC-6**.
- Import: a spawned process imports the reference `app.ts` and exits by itself with no setup call logged. Verifies **AC-7**.
- Stop: the recorded order for two modules and three providers, one failing step among them, and a second `stop()` call. The fake sink's `closed` count is 1 and comes last. Verifies **AC-8**.
- Container: `containerProvider` with a scoped binding serves a request, `built.stop()` runs once and before an earlier provider's hook, and a missing token surfaces as a boot error. Verifies **AC-9**.
- Logger: `app.logger` identity, the `logger` key in a provider and a module, `serve` logging a stop failure with no `logger` option, and `provide: { logger }` rejected. Verifies **AC-10**.
- Timeout: the shutdown fixture with a hook that never settles and `stopTimeout: 200` exits 1 and prints the step. With `false` and a second signal it exits 1. A fast stop exits 0 with no timeout record. A sink whose `flush` never settles still exits within the limit. Bad values, including one above 2147483647, throw. Verifies **AC-11**.
- Regression: the existing shutdown, serve, app, scopes, and container suites pass, and importing `ala-js` still loads nothing from `src/logging`. Verifies **AC-10**, **AC-12**.
- Serve failure: the reference `main.ts` on a taken port logs `Startup failed.`, runs the provider hooks, and exits 1. Verifies **AC-13**.
- Reference app: boot, `POST` then `GET`, a replaced `auditLog` provider that the test reads, the stop order, and `main.ts` end to end. Verifies **AC-13**.

### Existing tests that change

| Test | Why it breaks | What it becomes |
|---|---|---|
| `apps/reference/boot.test.ts`, "a createApp error after build() disposes the singletons" | It mocks `createApp` on the `ala-js` namespace, which `bootApp` does not call through. | Moves to `packages/ala-js/src/core/boot.test.ts`: two modules with one name make `createApp` throw, and the test asserts the provider hooks ran in reverse and the error is unchanged. The reference file keeps only "without a boot error the app is returned and nothing is disposed". |
| `apps/reference/wiring.test.ts` and `isolation.test.ts`, every use of `AuditLogToken` in `override` | The token is removed. | Pass `createReferenceApp({ auditLog: defineProvider({ name: "auditLog", setup: () => ({ provide: { auditLog: fake } }) }) })` and assert on `fake`. |
| `wiring.test.ts`, `wiring()` with no arguments and the key list `["logger","idMaker","employees","auditLog"]` | `wiring` now takes the audit log, and binds neither `logger` nor `auditLog`. | Call `wiring(memoryAuditLog())` and expect `["idMaker","employees"]` as the keys of `built.provide`. |
| `wiring.test.ts`, the dispose order `["auditLog","employees"]` | The audit log is now stopped by its provider, after the container. | Boot through `createReferenceApp`, stop, and expect `employees`, then `auditLog`, then the logger's sink closed. |

The shutdown fixture `packages/ala-js/tests/fixtures/shutdown-app.ts` gains two flags. `--hang-stop` adds a module named `hanger`, listed last, whose `stop` hook returns a promise that never settles, so the timeout record's `step` is `module "hanger"`. `--stop-timeout=<n>` passes `stopTimeout: n` to `serve`, and `--stop-timeout=false` passes `false`. Without the flag the fixture passes nothing.

## Build plan

Ordered as a tracer bullet: the first task runs one provider through the real reference app and `main.ts`, and the later tasks thicken that thread.

1. Add `defineProvider`, and a first `bootApp` that runs providers in list order, merges what they add, calls `createApp`, and stops providers in reverse. Move the reference audit log into `auditLogProvider` and boot the reference app through `bootApp`, with the container still built by hand and passed in. Satisfies **AC-1**, **AC-2**, part of **AC-13**.
2. Move the guard view to `guard.ts` and `isPlainObject` to `support`, and add every check in the error table. Satisfies **AC-3**, **AC-5**.
3. Add cleanup of a failed boot. Satisfies **AC-6**, **AC-7**.
4. Add the provider `scopes` result and `containerProvider`, pass the scope view without `stop` to `createApp`, and switch the reference app to it. Remove the hand written cleanup in `app.ts`, `LoggerToken`, and `AuditLogToken`. Satisfies **AC-9**, part of **AC-13**.
5. Add the logger ownership: the required `logger` option and key, `app.logger`, `app.ownsLogger`, the stop failure records, `logger.close()` as the last stop step, and the `serve` default and its logging rule. Rework `main.ts` to one hand off, `logger.fatal`, and `app.stop()` after a failed `serve`. Apply the [table of changed tests](#existing-tests-that-change). Satisfies **AC-8**, **AC-10**, **AC-13**.
6. Add `app.stopStep`, `stopTimeout` in `serve`, the single exit flag, and the `--hang-stop` and `--stop-timeout` flags in the shutdown fixture. Satisfies **AC-11**, **AC-12**.
7. Add the `BootNeeds` type and its type tests. Satisfies **AC-4**.
8. Update the `core` and `container` READMEs, `apps/reference/README.md`, `scripts/outside-view.ts`, and the stop signal row in `docs/js-bun-idioms.md`. Run the gate. Satisfies **AC-14**.

## Consequences

**Positive**:

- An app adds infrastructure with one function and one list entry. The container stays optional.
- One function owns boot cleanup, so no app repeats it.
- Shutdown has one path and a known upper bound.
- The logger is passed once.
- A test swaps a dependency by passing a different provider.

**Negative / tradeoffs**:

- Boot order is your job. Listing a provider before the one it needs is an error, not something the framework sorts out.
- A missing key is found when the provider that reads it runs, so earlier providers may already have opened a connection. They are stopped in cleanup, but the work was done.
- The type check is by key name. A provider that adds `db` with the wrong type for a later reader is not caught by `BootNeeds`.
- `bootApp` always needs a logger, so the smallest booted app has one more line than the smallest `createApp` app. Tests pass `createLogger({ sinks: [] })`.
- Boot has no time limit, and a stop signal during boot ends the process without running any stop hook.
- A provider that puts a secret in an error message leaks it through the wrapped boot error.
- The 10 second default can cut a slow drain. Under plain Docker it races the platform's own 10 second kill.
- There are now two ways to build an app, `createApp` and `bootApp`, which the docs must explain.

**Neutral**:

- There is no `start` hook yet. The queue (027) or the scheduler (031) adds one when it needs to begin work only after the whole app is wired.
- Uncaught errors and unhandled rejections keep Bun's default behavior. Scope 013 decides the policy.
- `App` gains three optional properties, so a hand written `App` in a test still type checks.
- Spec 0005's stop order (modules, then the container) still holds for `createApp({ scopes })` used directly.

## Updates to earlier specs

Applied as one line notes when this spec is confirmed:

- Spec 0003, E5: the forced stop is a process exit in `serve`, and the `HttpEngine` signature is unchanged.
- Spec 0004, "serve": the note that there is no timeout is replaced by `stopTimeout`.
- Spec 0005, S3 and S4, and the reference app: the provider shape is `defineProvider`, the container joins through `containerProvider`, and its stop runs at its place in the provider order.
- Spec 0006, Follow-up: a provider builds the signer from config.
- Spec 0007, the reference app: `LoggerToken` is removed, and `bootApp` owns closing the logger.

## Follow-up

- [ ] Scope 008: decide whether a module may carry its own providers, and how `uses` meets the boot record.
- [ ] Scope 013: decide whether uncaught errors and unhandled rejections trigger the graceful shutdown.
- [ ] Scope 027 or 031: add a `start` hook if work must begin only after every provider and module is set up.
- [ ] Scope 021 or 022: build the `signing` provider when the first module signs something.
- [ ] Scope 036: readiness during `stopping`, so a load balancer stops sending traffic before the listener closes.
- [ ] Consider checking value types, not only key names, in `BootNeeds` if a wrong type slips through in practice.
