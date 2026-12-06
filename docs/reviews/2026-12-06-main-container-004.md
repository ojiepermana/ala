# Review, main (scope 004 container, spec 0005), 2026-12-06

**Reviewed by**: Sonnet 5.5 fresh reviewer (author on a different session)
**Scope**: 41 files, commit range 89b6299..HEAD (c5e285a) plus uncommitted test additions, on main
**Verdict**: Approve with nits

## Summary

The change adds the optional `ala-js/container` folder (tokens, three lifetimes, graph check, scopes, `AsyncLocalStorage` metadata), the `ScopeOpener` seam in `http`, the per request scope in the kernel, the `scopes` and `scopeMetadata` options and the new stop order in `createApp`, boundary rule 25, and the reference app wiring with an interleaving isolation proof. I traced the build, graph check, scope, dispose, and kernel paths against AC-1 to AC-14 and the Errors table and found no behavior that contradicts the spec, and no blocker or major. The remaining findings are small robustness and consistency points, mostly in the reference app and in options that fail silently.

The three deliberate deviations hold up on merit. `Values` mapping to a mutable tuple is required for rest parameters. The extra `Made` parameter on `TransientBinding` is what makes an async factory on an object typed token a type error, and the types test pins it. `ContainerErrorCode` and `KernelOptions` are exported types that public signatures reach, so rule 10 of spec 0001 asks for them. Changing `app.test.ts` to build through `createReferenceApp()` is a sound consequence of the POST handler needing a scope.

## Minor

### 🟡 A boot failure after `build()` leaks the singletons, `apps/reference/app.ts:17`
**Problem**: `createReferenceApp` awaits `build()` (which may open real resources once the reference app has a database) and then calls `createApp`, which throws synchronously on a bad module, duplicate route, or missing key. Nothing calls `built.stop()` on that path, so the singletons' dispose hooks never run.
**Why it matters**: The reference app is the pattern users copy, and the spec's own sketch has the same shape. With a real adapter this leaks a connection on every failed boot (visible mostly in tests and watch restarts).
**Suggested fix**: In `createReferenceApp`, wrap `createApp` in a try/catch that awaits `built.stop()` and rethrows. Add a test with a module that makes `createApp` throw and assert the dispose order ran. Consider noting the pattern in the container README.

### 🟡 `scopeMetadata` without `scopes` is silently ignored, `packages/ala-js/src/core/app.ts:108`
**Problem**: `createApp({ scopeMetadata })` with no `scopes` passes both to the kernel, which only reads `scopeMetadata` inside the scoped branch. The function is never called and nothing says so.
**Why it matters**: A user who forgets `scopes` sees a handler read `scopeMetadata()` as `undefined` or hits the "no scopes" error and may not connect it to the option they set. The rest of `createApp` fails fast on boot mistakes.
**Suggested fix**: Throw at `createApp` (or `createKernel`) when `scopeMetadata` is given without `scopes`, with a message that names both, plus a test. If the silent behavior is intended, say so in the `CreateAppOptions` doc comment and in the core README.

### 🟡 The default reference app retains every audit entry forever, `apps/reference/audit.ts:36`
**Problem**: `memoryAuditLog().write` appends to a map keyed by request id and nothing ever trims it. `main.ts` serves the default wiring, so every `POST /employees` adds an entry that lives until the process ends.
**Why it matters**: It is the same class of growth as the in memory employee store, which is documented as temporary, but the audit log is not mentioned there. A reader may copy it as an audit log pattern.
**Suggested fix**: Say in the file header and the reference README that the log is a test and demo sink that grows with traffic, or cap it. No behavior change is needed for this scope.

### 🟡 The promise check in `Sync` has a hole for a union return, `packages/ala-js/src/container/builder.ts:20`
**Problem**: `Sync<T, Made>` only turns the return type to `never` when `Made` as a whole is a promise. A factory typed `() => X | Promise<X>` on a token whose type is wide (`unknown`, or an object type that `Promise<X>` also satisfies) passes `bun check`, and AC-12 says a promise from a transient or scoped factory is a type error.
**Why it matters**: The run time `async` error still catches it, so nothing unsafe is handed out. The only cost is a late failure where the spec promises an early one.
**Suggested fix**: Either test `[Extract<Made, PromiseLike<unknown>>] extends [never]` so a union containing a promise also fails, or record the limit next to the existing "token of a promise type" exception in the README and the spec. Add a type test either way.

## Nits

- ⚪ `scripts/boundaries/rules.ts:4`, the header comment lost its joining word: "22 and 23 from spec 0002" now runs into "24 from spec 0003" without "and" or a comma. Re-wrap the sentence.
- ⚪ `apps/reference/wiring.ts:29`, `String(metadata.requestId)` turns a missing id into the string `"undefined"`, so all such requests share one trail key. Fine for the reference app, but a one line comment or a guard would stop readers copying it.
- ⚪ `apps/reference/isolation.test.ts:6`, two import lines from `./audit.ts`; merge them. Also `await app.stop()` on line 78 is skipped when an assertion above fails, so use a `try/finally` or `afterEach`.
- ⚪ `packages/ala-js/src/container/built.ts:131`, a transient function in `provide` and the one in `resolveShared` share `makeTransient`, which is good, but a request after `app.stop()` answers a bare `500` and logs the full `stopped` error through `console.error`. A `503` would be more accurate; the spec fixed `500` for now, so only worth a follow-up item with scope 006.

## Strengths

- The graph check and `build()` honor the spec's ordering exactly (missing, cycle, lifetime; creation order C, A, B; dispose in reverse), run no user code before the check, and snapshot the bindings synchronously before the first `await`, so a later `override` cannot change an in-flight `build()`.
- Cleanup paths are careful: failed builds dispose the singletons already made and wrap cleanup failures in an `AggregateError` led by the build error, dropped promises get a `catch` first, and `stop()` and `scope.dispose()` are memoized and keep going past a failed hook.
- Kernel integration is small and keeps the seam clean: `http` and `core` import nothing from `container`, rule 25 has failing and passing workspace tests, and an app without `scopes` pays one `undefined` check.
- The isolation test is a real proof: both handlers are parked at the same `await`, released in reverse, and `seenRequestId` is read after the await, so a broken `AsyncLocalStorage` or a shared scope would fail it.
- The types test pairs every `@ts-expect-error` with the run time behavior, so one file guards both `bun check` and `bun test`.

## Test coverage

Coverage is thorough for a configured runner. `container.test.ts` (about 850 lines with the uncommitted additions) covers each row of the Errors table with a spy factory that is never called, creation and dispose order, override, double `stop()`, partial dispose failure, build failure cleanup, stopped and disposed states, and metadata across `await`. `core/scopes.test.ts` covers the kernel flow (scope per matched request, dispose after a throwing or rejecting handler, a bad `scopeMetadata` result, the flat stop error, the no scopes message). The boundary check has rule 25 tests, `index.test.ts` pins the `./container` export, and `outside-view` exercises the built `.d.ts` files. The uncommitted additions close real gaps (unhandled rejection from a dropped promise, null prototype metadata, the diamond lifetime path, an override after `build()` was called).

Untested: `scopeMetadata` given without `scopes`; a `createApp` failure after `build()` in the reference app (finding 1); a union return type on a transient factory (finding 4).
