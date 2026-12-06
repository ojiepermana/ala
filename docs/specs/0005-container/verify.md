# Verify: Container · spec 0005 · updated 2026-12-06
_Steps derived from spec 0005 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [x] Run `bun apps/reference/main.ts`, then `curl -s -X POST localhost:3000/employees -d '{"name":"Sam"}'` → `201` with `{"id":1,"name":"Sam"}`; `curl -s localhost:3000/employees/1` → the same employee → AC-13
- [x] Press Ctrl+C on that server → it exits with code 0 and prints nothing extra (module hooks, then the container, AC-10 stop order) → AC-10, AC-13
- [x] In a scratch file, `import "ala-js"` only, and check `Object.keys(await import("ala-js"))` → no container export; `ala-js/container` loads only when imported → AC-11, AC-14

## Commands

- [x] `bun run gate` → exits 0 (format, lint, boundaries, `bun check`, `bun test --parallel`, build) → AC-14
- [x] `bun run outside-view` → `outside view passed`; the throwaway app builds `provide` and `scopes` from `ala-js/container` and type checks under a strict tsconfig → AC-1, AC-14
- [x] `bun check` → passes, which proves every `@ts-expect-error` in `packages/ala-js/src/container/container.types.test.ts` still fails to type check (missing `provide` key, wrong `make` argument, async scoped and transient factories, a `make` parameter with no `needs`) → AC-1, AC-12
- [x] `bun test packages/ala-js/src/container` → token name rule, singleton once per build in `needs` order, transient fresh per use, scoped cached per scope → AC-1, AC-2, AC-3, AC-4
- [x] Same file: every row of the errors table, each with a spy factory that is never called (`missing`, then `cycle`, then `lifetime`) → AC-5
- [x] Same file: `override` keeps lifetime and position, rejects unbound, scopeMetadata, and a transient dispose; the graph check runs on the overridden graph → AC-6
- [x] Same file: A (needs C), B, C created C, A, B and disposed B, A, C; double `stop()`; one failing dispose among three; a failing third factory disposes the first two; cleanup failure gives the `AggregateError` led by the build error → AC-7
- [x] Same file: `scopeMetadata()` across `await`, `undefined` outside, nested scopes restore the outer, assignment throws `TypeError` → AC-8
- [x] `bun test packages/ala-js/src/core/scopes.test.ts` → one scope per matched request, default random `requestId`, `scopeMetadata(request)` override, validation inside the scope, dispose after a throwing handler, a rejected dispose logged without changing the response, `500` after `app.stop()`, flat `N stop hook(s) failed.` → AC-10
- [x] Same file: an app without `scopes` answers `500` with `This app has no scopes. Pass a built container as scopes to createApp.` on `context.scope.get()` → AC-11
- [x] `bun run boundaries` → exits 0; `bun test scripts/boundaries` → rule 25 fails `core` or `http` importing `container`, passes their test files → AC-11
- [x] `bun test apps/reference/isolation.test.ts` → two requests (`req-a`, `req-b`) held at the same await, released in reverse; each trail holds only its own two entries with its own `seenRequestId` → AC-9
- [x] `bun test apps/reference/wiring.test.ts` → POST then GET, then `app.stop()` disposes the audit log before the store → AC-13

## Value sourcing

- [x] `provide` keys are the token names of singletons and transients, in bind order; scoped names never appear (`wiring.test.ts`: `["idMaker", "employees", "auditLog"]`)
- [x] Creation order follows the `needs` graph with ties by `singleton()` call order (the C, A, B test); change the bind order and the creation order changes with it
- [x] Factory arguments arrive in `needs` list order (`needs: [Id, Id]` gives two fresh, distinct values)
- [x] `scope(metadata)` stores a frozen copy: mutate the source object after `scope()` and `scopeMetadata()` still returns the old value; `scope()` with no argument gives `{}`
- [x] Kernel metadata: no `scopeMetadata` option gives `{ requestId: <uuid> }`, distinct per request; with one, its result wins; no request header is read by default (send `x-request-id` and see it ignored)
- [x] `scopeMetadata()` reads the store set by `scope.run`: inside a dispose hook it still sees the scope's metadata
- [x] `scopeMetadataToken` in `needs` gives the resolving scope's own `metadata` object
- [x] Error messages carry token names only: bind a singleton whose value holds a secret string, break the graph, and check the message does not contain it
- [x] Reference audit trail `requestId` is `String(metadata.requestId)`; `seenRequestId` is read at `record` time (`undefined` outside a scope)
- [x] `app.stop()` error list: module failures in run order, then the container's dispose failures, flattened
- [x] Isolation identities come from the test only `scopeMetadata` reading `x-test-id`
- [x] A failed scope dispose goes to `console.error`, the same place as an unknown handler error

## Acceptance-criteria coverage

- AC-1: outside view, `bun check`, container tests · AC-2: container tests · AC-3: container tests · AC-4: container tests · AC-5: errors table tests · AC-6: override tests · AC-7: lifecycle tests · AC-8: metadata tests · AC-9: isolation test · AC-10: `core/scopes.test.ts`, Ctrl+C · AC-11: no scopes test, rule 25, root export check · AC-12: types test · AC-13: reference run, `wiring.test.ts` · AC-14: gate, outside view
