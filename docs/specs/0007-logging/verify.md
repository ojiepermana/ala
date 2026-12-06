# Verify: Logging · spec 0007 · updated 2026-12-06
_Steps derived from spec 0007 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [x] Run `bun apps/reference/main.ts` in a real terminal (no pipe), then `curl -XPOST localhost:3000/employees -d '{"name":"Sam"}'` → one pretty line `HH:MM:SS.mmm INFO  Employee created. requestId=… module=employee employeeId=1` in local time, colored (level green, time and keys dim) → AC-10, AC-15
- [x] Same, with `NO_COLOR=1` → the same line with no ANSI codes; with `FORCE_COLOR=1 … | cat` → colors even when piped → AC-10 (Value sourcing: color)
- [x] Same, with `LOG_FORMAT=json` in a terminal → JSON lines even on a terminal → AC-10, AC-15 (Value sourcing: format)
- [x] `bun apps/reference/main.ts | cat`, then the same POST → one JSON line with keys in the order `time`, `level`, `message`, `requestId`, `module`, `employeeId`; `time` is ISO 8601 UTC → AC-9, AC-15
- [x] Two POSTs → two different `requestId` values; the `Listening on` line stays plain text → AC-5, AC-15
- [x] `LOG_LEVEL=warn bun apps/reference/main.ts | cat`, then a POST → no `Employee created.` line → AC-2, AC-15 (Value sourcing: threshold)
- [x] `LOG_LEVEL=loud` and `LOG_LEVEL=INFO` and `LOG_FORMAT=xml` → exit 1, stderr names the setting and its rule, stdout empty → AC-15
- [x] Ctrl+C the running app → exits 0, no extra output → AC-14, AC-15

## Commands

- [x] `bun test packages/ala-js/src/logging` → records, levels, merge order, child, failures, flush and close, value walk, redaction, exact JSON and pretty lines, and the no cost checks all pass → AC-1 to AC-12, AC-16
- [x] `bun test packages/ala-js/tests/conformance` → `logSinkConformance` passes for `consoleSink (json)`, `consoleSink (pretty)`, and `fakeLogSink` → AC-13
- [x] `bun test packages/ala-js/src/http packages/ala-js/src/core packages/ala-js/tests/shutdown.test.ts` → with a logger: one `Request failed.` record with the scope's `requestId`, `method`, and `path` without the query string; three engine records; no `console.error`; a stop failure logged and flushed before exit. Without a logger: `console.error` as before → AC-14
- [x] `bun test apps/reference` → the interleaved requests each log their own `requestId` (Ben first, then Ann), a record outside a request has none, `app.stop()` closes the logger once after the store, the boot test reads the JSON line → AC-5, AC-15
- [x] `bun run boundaries` and `bun test scripts/boundaries` → rule 26 passes on the tree and fails on a value import, a mixed `import { type … }`, and a root re export of `logging` → AC-16
- [x] `bun run outside-view` → the packed package resolves `ala-js/logging`, the root export has no `createLogger` or `consoleSink`, and the app prints `hello r1 [redacted]` → AC-17
- [x] `bun run gate` → exit 0 → AC-17

## Value sourcing

- [x] `time`: a logger with `now: () => 0` gives `time: 0` and JSON `"1970-01-01T00:00:00.000Z"`; with no `now`, `time` is within a second of `Date.now()` → AC-3
- [x] `level`: each of the six methods writes its own name → AC-1
- [x] `requestId`: with `context: scopeMetadata`, a record inside `scope.run` carries that scope's id; a custom `scopeMetadata` (header `x-test-id`) is what appears; a record outside any scope has none → AC-5
- [x] Redacted keys: `redact: ["pin"]` hides `pin` and no longer hides `password`; the default hides `access_token` but not `tokenCount` → AC-8
- [x] Format: `consoleSink({ isTTY: true })` writes pretty, `isTTY: false` writes JSON, an explicit `format` wins over `isTTY` → AC-10
- [x] Color: `color: true` adds ANSI codes in pretty, `color: false` none, and JSON never has them → AC-10
- [x] Where a line goes: a `write` option receives every line with its trailing `\n`; without it, lines reach stdout → AC-10
- [x] Kernel `requestId`: an error thrown inside a handler (after the scope's `run` returns) still carries the metadata the kernel built → AC-14
- [x] Kernel `method`, `path`: `GET /boom?token=abc` logs `method: "GET"`, `path: "/boom"`, and never `abc` → AC-14
- [x] Reference threshold and format: `LOG_LEVEL` and `LOG_FORMAT` set the logger; empty values count as unset → AC-15
- [x] Reference `employeeId`: the second POST logs `employeeId: 2`, the store's id → AC-15
- [x] Reference `module`: every employee record has `module: "employee"` from `logger.child` → AC-15

## Acceptance-criteria coverage

- AC-1, AC-3: `logger.test.ts` (create and write) and the Value sourcing `time` and `level` steps
- AC-2: `logger.test.ts` (levels) and the manual `LOG_LEVEL=warn` step
- AC-4: `logger.test.ts` (child loggers)
- AC-5: `apps/reference/isolation.test.ts` and the `requestId` step
- AC-6, AC-7, AC-8: `serialize.test.ts`
- AC-9, AC-10: `console-sink.test.ts` and the terminal and pipe steps
- AC-11, AC-12: `logger.test.ts` (failures, flush and close)
- AC-13: the conformance runs
- AC-14: `kernel.test.ts`, `bun-engine.test.ts`, `core/scopes.test.ts`, `tests/shutdown.test.ts`
- AC-15: `apps/reference/main.test.ts`, `wiring.test.ts`, `isolation.test.ts`, and the manual boot steps
- AC-16: rule 26 tests and the `require.cache` checks in `logger.test.ts`
- AC-17: `bun run outside-view` and `bun run gate`
