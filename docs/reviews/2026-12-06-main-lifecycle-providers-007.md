# Review, main, 2026-12-06

**Reviewed by**: Claude Opus 5.5 (author on an unknown model)
**Scope**: 46 files, uncommitted
**Verdict**: Changes requested

## Summary

This change adds providers (`defineProvider`), an async `bootApp` that runs them in list order and cleans up on a failed boot, `containerProvider`, logger ownership on the booted app, and a bounded shutdown in `serve` through `stopTimeout`. The reference app now boots through two providers. The code follows spec 0008 closely, the error table is covered row by row, and `bun check`, `bun test` (700 pass), lint, format, and the boundary check all pass. The one real gap is that the new rule in `serve` that a booted app logs its own stop failures is never exercised by a test, so the promise "no failure is written twice or after the logger closed" rests on reading the code. The rest are small edges.

## Major

### 🟠 The `ownsLogger` branch in the signal path has no test, `packages/ala-js/src/core/serve.ts:102`

**Problem**: `serve` skips recording `app.stop()` failures when `app.ownsLogger === true`. This is the branch that keeps AC 10 true (no double record, no write to a logger that the app already closed). No test drives it. The shutdown fixture `packages/ala-js/tests/fixtures/shutdown-app.ts` builds its app with `createApp`, so `ownsLogger` is never true there. The reference `main.test.ts` SIGINT test stops cleanly, so it has no failure to record. `serve.test.ts` only covers `running.stop()` from code, where `report` is false and the branch is not reached.
**Why it matters**: if the condition is inverted or dropped in a later edit, a booted app writes every stop failure twice, the second time after `logger.close()`, and nothing fails. This is branching logic that the spec names as a contract.
**Suggested fix**: add a fixture flag (for example `--boot`) that builds the app with `bootApp` and a failing provider or module stop, send SIGTERM, and assert the sink sees exactly one `Stop step failed.` record per failure and that exit is 1. Alternatively, a unit test with a fake engine and `signals: true` is harder because of `process.exit`, so the spawned fixture is the simpler route.

## Minor

### 🟡 After a booted app stops, `serve` flushes a closed logger and the timeout path can write to it, `packages/ala-js/src/core/serve.ts:131` and `:120`

**Problem**: with a booted app, `app.stop()` ends with `logger.close()`, which closes every sink. The normal signal path then calls `logger.flush()`, which calls `flush` on sinks that are already closed. If that flush hangs, the timeout fires and writes `Shutdown timed out.` to the same closed logger, so the record is likely lost. The fixture test "a flush that never settles" uses `createApp`, so it does not see this case.
**Why it matters**: the console sink tolerates it today, but a file or network sink added later may throw or drop writes after close, and the operator loses the one record that explains a slow exit.
**Suggested fix**: skip the final flush when `app.ownsLogger === true` and `logger === app.logger` (the app already flushed during close), and in `onTimeout` fall back to `console.error` when the timed out step is past the app's logger close. At least note the limit in the core README.

### 🟡 A module stop hook that throws an `AggregateError` is not flattened, unlike a provider hook, `packages/ala-js/src/core/boot.ts:246`

**Problem**: `buildApp` pushes module hook failures as they are and wraps them in its own `AggregateError`. `bootApp` flattens that wrapper one level, so a module's own `AggregateError` stays nested, while a provider's `AggregateError` is flattened (line 255). AC 8 says a nested `AggregateError` is flattened one level for every failure.
**Why it matters**: the logged records and the thrown `errors` list have a different shape depending on whether the failing hook was a module or a provider.
**Suggested fix**: flatten module hook failures in `buildApp.runStops` as the `scopes` branch already does, or flatten twice for the inner app in `bootApp`. Add a case to the "every step runs past a failure" test.

### 🟡 A provider that needs and adds the same key passes the types but always fails at run time, `packages/ala-js/src/core/boot.ts:44`

**Problem**: `StepNeeds` only looks at earlier and later providers, never the provider itself. A provider whose `setup` reads `url` and returns `provide: { url }` makes `BootNeeds` ask for `url` in `provide`, and then boot fails with `Provider "db" adds "url", but provide already added it.` The outside view type example in `scripts/outside-view.ts` uses exactly this shape (`needsUrl`), which makes it a misleading model for users.
**Why it matters**: the type error points the author to a fix that cannot work.
**Suggested fix**: either type a self added key as a message string (as for a later provider), or document it as a known limit, and change the outside view example to a provider that adds a different key.

## Nits

- ⚪ `packages/ala-js/src/core/provider.ts:30`, `defineProvider` and `containerProvider` gained a third generic `Name` that the spec's public surface does not show; add a one line note to spec 0008.
- ⚪ `packages/ala-js/src/core/serve.ts:73`, the listener failure is recorded as `{ error }` with no `step`, while `bootApp` records `{ step, error }`; adding `step: "listener"` would make the records uniform.
- ⚪ `packages/ala-js/src/logging/serialize.ts:59`, a third copy of `isPlainObject` remains; `logging` could import the one now in `support`.
- ⚪ `packages/ala-js/src/support/README.md`, the testing section does not mention the new `plain-object.test.ts`.
- ⚪ `apps/reference/app.ts:17`, `createReferenceApp` is not `async` as the spec shows; equivalent today, but `async` would turn a future sync throw into a rejection.
- ⚪ `apps/reference/main.ts:37`, if `logger.close()` ever rejects, top level await prints a stack; wrap it in `.catch(() => {})` like the serve branch.

## Strengths

- `bootApp` is easy to follow: one loop, the stop hook pushed before the later checks so an invalid result still gets cleaned up, and a guard that tells its own error apart from a wrapped one through a `WeakSet`.
- The error table is covered row by row in `boot.test.ts`, including odd values (`new Date()`, `new Map()`, `Object.create(null)`), and the `BootNeeds` type tests pin the reorder message.
- The `exiting` flag and clearing the timer only right before `process.exit` make the exit code independent of the race between the normal path and the timeout, and the fixture tests check the real process exit codes and timing.
- The doc row in `docs/js-bun-idioms.md` records a real Bun behavior found while building (a hung promise with no timer lets the process exit 0).

## Test coverage

Strong overall. Covered: provider order and async awaiting, the guard during and after an `await`, every error table row, cleanup on failed boot including flattened cleanup failures, stop order with failures and a second call, `stopStep`, logger identity and ownership, `containerProvider` with scoped values and a `ContainerError`, `stopTimeout` validation and the timeout, flush hang, and `false` cases in a spawned process, and the reference app on a taken port. Not covered: the `ownsLogger` skip in the `serve` signal path (Major above), a signal driven shutdown of a booted app with a failing hook, and a module hook that throws an `AggregateError` under `bootApp`.
