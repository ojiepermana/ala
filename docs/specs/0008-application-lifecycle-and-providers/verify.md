# Verify: Application lifecycle and providers · spec 0008 · updated 2026-12-06
_Steps derived from spec 0008 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [x] Run `bun apps/reference/main.ts` with `PORT=0`, `POST /employees` `{"name":"Sam"}`, then press Ctrl+C → `201`, one JSON log line, exit code 0 → AC-12, AC-13
- [x] Start a listener on a port, then run `PORT=<that port> bun apps/reference/main.ts` → stdout holds one `fatal` record `Startup failed.`, no `Listening on` line, exit code 1 → AC-13
- [x] Run `bun -e 'await import("./apps/reference/app.ts")'` → prints nothing and exits 0 by itself (no setup ran, no port opened) → AC-7
- [x] Run the shutdown fixture with `--hang-stop --stop-timeout=200`, send `SIGTERM` → stderr says `Shutdown did not finish in 200 ms. Still running: module "hanger".`, exit code 1 → AC-11
- [x] Same with `--logger` added → a `Shutdown timed out.` record whose `step` is `module "hanger"` reaches stdout before exit → AC-11
- [x] Run the fixture with `--hang-flush --fail-stop --stop-timeout=300`, send `SIGTERM` → exits 1 within about 1.5 s, the timeout record's `step` is `flush` → AC-11
- [x] Run the fixture with `--hang-stop --stop-timeout=false`, send `SIGTERM`, wait, send a second `SIGTERM` → stays up until the second signal, then exits 1 at once → AC-11, AC-12

## Commands

- [x] `bun test packages/ala-js/src/core/boot.test.ts` → every test passes (order, guard, error table, cleanup, stop order, logger) → AC-1, AC-2, AC-3, AC-5, AC-6, AC-8, AC-10
- [x] `bun check` with `packages/ala-js/src/core/boot.types.test.ts` → no unused `@ts-expect-error`, the reorder message type equality holds → AC-4
- [x] `bun test packages/ala-js/src/container/provider.test.ts` → the container serves a scoped value, stops once before the earlier provider, and a missing token fails the boot with a `ContainerError` cause → AC-9
- [x] `bun test packages/ala-js/src/core/serve.test.ts packages/ala-js/tests/shutdown.test.ts` → the logger default, `stopTimeout` validation, and every signal path pass → AC-10, AC-11, AC-12
- [x] `bun test apps/reference` → the replaced `auditLog` provider is the object the test reads, and the stop order is store, audit log, logger → AC-13
- [x] `bun run outside-view` → prints `booted 201` from the packed package → AC-14
- [x] `bun run gate` → exits 0 → AC-12, AC-14

## Value sourcing

- [x] The record a provider sees: give `provide: { base: 1 }` and two providers; the second sees `base`, `logger`, and the first's keys, never a later provider's key → `bootApp`, the record
- [x] `<source>` in the same key error: collide a key with `provide`, with `logger`, and with another provider → the message names `provide`, `the logger option`, and `provider "<other>"` → `bootApp`, the source
- [x] `scopes` for the kernel: one provider returns `scopes` → a matched request opens one scope; a second provider returning `scopes` fails the boot → `bootApp`, scopes
- [x] Stop order: three providers and two modules → module hooks reversed, then providers reversed, then the logger → `app.stop()`, the stop list
- [x] `app.stopStep`: read it from inside each hook → `module "<name>"`, then `provider "<name>"`, undefined after → `app.stopStep`
- [x] The logger in `serve`: no `logger` option on a booted app → the default engine and the stop records use `app.logger` → `serve`, the logger
- [x] `timeoutMs`: pass `stopTimeout: 200`, then leave it out → the record says `200`; the default is `10000` → `serve`, `timeoutMs`
- [x] `step` in the timeout record: hang the listener stop, a module hook, and the final flush in turn → `listener`, `module "<name>"`, `flush` → `serve`, the step
- [x] `step` in a stop failure record: fail a module hook and a provider hook → `modules` and `provider "<name>"` → `app.stop()`, the step
- [x] The exit code: clean stop 0, a failed hook 1, a timeout 1, a second signal 1 → `serve`, the exit code
- [x] The logger in `main.ts`: set `LOG_FORMAT=pretty` → the startup failure record follows that format → `main.ts`, the logger

## Acceptance-criteria coverage

- AC-1 … `boot.test.ts` order and shape · AC-2 … `boot.test.ts` order, async order · AC-3 … `boot.test.ts` missing dependency · AC-4 … `boot.types.test.ts` · AC-5 … `boot.test.ts` error table · AC-6 … `boot.test.ts` failed boot · AC-7 … the import step, `boot.test.ts` no side effects · AC-8 … `boot.test.ts` app.stop() · AC-9 … `container/provider.test.ts` · AC-10 … `boot.test.ts` logger, `serve.test.ts` default · AC-11 … the fixture steps, `serve.test.ts` validation · AC-12 … the existing shutdown and serve suites, the gate · AC-13 … `apps/reference` tests and the taken port step · AC-14 … outside view and the gate
