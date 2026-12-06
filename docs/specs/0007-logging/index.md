# 0007. Logging: one small logger, structured records, and replaceable sinks

**Date**: 2026-12-06
**Status**: Accepted

## Summary

Ala ships a small logger in `ala-js/logging` with no dependency. You create it once in `main.ts`, pass it to modules as a plain argument, and call `log.info("message", { fields })`. Each call becomes one structured record that goes to a list of sinks (a sink is the place a record is written, such as the console). A context function adds the request ID from the container's request scope, so lines from overlapping requests stay apart. The built in console sink prints JSON lines in production and short readable lines on a terminal, and it needs no outside service.

## Requirements

This spec is linked to scope [006](../../scope/006-logging.md). Its **Done when** line, the observability items of `BUN-PRD-001`, the follow ups of specs [0004](../0004-walking-skeleton/index.md), [0005](../0005-container/index.md), and [0006](../0006-configuration/index.md), and the wiring rules W1 to W7 of [spec 0003](../0003-core-contracts/index.md#question-1-how-a-module-service-receives-infrastructure-the-wiring-rule) are the source of these criteria.

**User stories**:

- As an app author, I want to log a message with fields in one call, so that every line can be searched by field.
- As an app author, I want each line to carry the ID of its request without passing the ID around, so that I can follow one request through overlapping traffic.
- As an operator, I want JSON lines on stdout with a level I can set, so that any log collector can read them with no extra service.
- As an app author, I want readable lines when I run the app in a terminal, so that local work needs no extra tool.
- As an app author, I want passwords, tokens, and config secrets hidden in logs by default, so that a careless log call is not an incident.
- As an adapter author, I want a small sink contract with a test suite, so that I can send records to a file or a telemetry service.
- As a test author, I want a memory sink, so that a test can assert on records without reading stdout.

**Acceptance criteria**:

- **AC-1 (create and write)**: `createLogger(options?)` returns a frozen `Logger` with the methods `trace`, `debug`, `info`, `warn`, `error`, and `fatal`. Each takes `(message: string, fields?: LogFields | Error)`. A call at or above the threshold builds exactly one `LogRecord` and passes the same frozen record to every sink, in list order. The default threshold is `info`. The default sink list is `[consoleSink()]`. An empty sink list is allowed and writes nothing. A log call returns `undefined` and is synchronous up to the point where each sink's `write` has been called.
- **AC-2 (levels)**: the order is `trace` < `debug` < `info` < `warn` < `error` < `fatal`. The `level` option also accepts `silent`, which writes nothing. A call below the threshold does no work: it does not call the context function, does not read the fields, and calls no sink. `logger.isEnabled(level)` tells whether a call at that level would write. `logger.level` is the threshold. A `level` option that is not one of the seven names makes `createLogger` throw `TypeError("level must be one of trace, debug, info, warn, error, fatal, silent.")`. `LOG_LEVELS` (the six names in order) and `isLogThreshold(value)` are exported so an app can validate a setting.
- **AC-3 (record)**: a record has `time` (milliseconds since the epoch, from the `now` option, default `Date.now`), `level`, `message`, and `fields`. `fields` is built by merging, in this order with later keys winning: the result of the context function, the bindings of the logger (see AC-4), then the fields of the call. A second argument that is an `Error` counts as `{ error: thatError }`. Any other second argument that is not a plain object (a string, an array, `null`) counts as `{ value: thatArgument }`. A message that is not a string is turned into one with `String()`, or into `[unreadable]` when that throws. A top level field named `time`, `level`, or `message` is stored as `time_`, `level_`, or `message_`, and it replaces a field that already has that longer name. `fields` and every object inside it has no prototype, so a key such as `__proto__` is kept as plain data. The record and everything inside it is frozen. The `sinks` and `redact` lists are copied when the logger is created, so a later change to the caller's arrays has no effect.
- **AC-4 (child)**: `logger.child(fields)` returns a new `Logger` that adds those fields (its bindings) to every record. It shares the parent's threshold, sinks, context function, redaction list, and clock. A child of a child merges bindings parent first. Bindings are made safe (AC-6 to AC-8) once, when `child` is called. `flush()` and `close()` on a child act on the shared sinks.
- **AC-5 (correlation)**: with `context: scopeMetadata` (from `ala-js/container`) and an app that uses scopes, a record written while a request is being handled carries that request's `requestId`. Two requests that are both paused at an `await` and resumed in reverse order each log their own `requestId`. A record written outside any request has no `requestId`. A context function that returns `undefined` adds nothing. `ala-js/logging` does not import the container.
- **AC-6 (safe values)**: before any sink sees a record, every field value is turned into plain JSON data by one walk. A value with a `toJSON` method is replaced by what it returns (so a `Secret` from `ala-js/config` becomes `[redacted]` and a `Date` becomes its ISO text). `toJSON` is called once per value: its result is walked without calling `toJSON` on it again, as `JSON.stringify` does. A `bigint` becomes its decimal string. A `Map` becomes an object keyed by `String(key)`, and a `Set` becomes an array. `undefined`, functions, and symbols are dropped from objects and become `null` in arrays. `NaN` and the infinities become `null`. An object met again on its own path becomes `[circular]`. Depth is counted the same way for the context result, bindings, and call fields: a top level field value is depth 1, each object, array, map, set, or error it holds adds 1, and a value at depth 9 or deeper becomes `[truncated]`. Any throw while a value is being read or walked (a getter, `toJSON`, a Proxy trap, a type check) gives `[unreadable]` for that value and the walk goes on. The caller's objects are never changed.
- **AC-7 (errors)**: an `Error` at any depth becomes an object with `name`, `message`, `stack`, then its own enumerable properties, then `cause` when it has one (walked the same way, counted against the depth limit), then `errors` for an `AggregateError`. The stack is always kept.
- **AC-8 (redaction)**: a field whose key matches the redaction list has its value replaced by `[redacted]`, whatever its type, at any depth, including inside errors, maps, and bindings. A key matches when its lower case form with every `_` and `-` removed ends with one of the entries, or with one of the entries followed by a single `s`. `DEFAULT_REDACT_KEYS` is `password`, `passwd`, `secret`, `token`, `authorization`, `cookie`, `credential`, `apikey`, `privatekey` (so `currentPassword`, `access_token`, `refreshTokens`, `Set-Cookie`, and `client_secret` all match, and `tokenCount` does not). The `redact` option replaces the list. An empty list turns key redaction off. An entry that is not a string, or that is empty after the same lower case and strip step, makes `createLogger` throw `TypeError("redact entries must be strings with at least one letter or digit.")`. The message text is never scanned.
- **AC-9 (JSON format)**: `consoleSink({ format: "json" })` writes one line per record: `JSON.stringify({ time, level, message, ...fields })` plus `\n`, where `time` is the ISO 8601 UTC text of `record.time`. The key order is `time`, `level`, `message`, then the fields in merge order. One record is always exactly one line.
- **AC-10 (pretty format and defaults)**: `consoleSink({ format: "pretty" })` writes `HH:MM:SS.mmm LEVEL message key=value ...` in local time, with the level in upper case padded to 5 characters. A string value of at least one character made only of ASCII letters, digits, and `_ . : / @ -` is written bare, and any other value (an empty string included) is written as JSON. A line with no fields ends right after the message, with no trailing space. A top level field whose value is an object with a string `stack` is left out of the `key=value` part and printed on the following lines, indented by two spaces, with each `cause` introduced by `caused by:`. Control characters in the message and in every line of a stack block are written as their JSON escapes. With no `format` option the sink uses `pretty` when its `isTTY` option is `true`, and `json` otherwise. The `isTTY` option defaults to `process.stdout.isTTY === true`. The `color` option defaults to `Bun.enableANSIColors` and applies only to `pretty`. Both defaults are read when the sink is created, not at import. All levels go to stdout.
- **AC-11 (a log call never throws)**: no log call, `child`, `flush`, or `close` ever throws or rejects into the caller. When a sink's `write` throws or returns a promise that rejects, the other sinks still get the record. The first failure of each sink is reported once with `console.error("[ala-js/logging] A log sink failed. Later failures of this sink are not reported.", error)`. Later failures of that sink are silent. A context function that throws is reported once in the same way with the text `[ala-js/logging] The context function threw. Later failures are not reported.`, and the record is written without context fields. A log call made while the same root logger is already inside a log call (a sink or a context function that logs) is dropped, and the first such call is reported once with the text `[ala-js/logging] A log call was made from inside a sink or the context function and was dropped. Later ones are not reported.`. The flag is cleared when the outer call returns, so a sink that logs later from its own async work is not affected. Every `console.error` report is itself wrapped in a `try`, and so is the check for a thenable returned by `write`.
- **AC-12 (flush and close)**: `logger.flush()` resolves after every write promise that was pending when it was called has settled, and then every sink's `flush()` (when it has one) has settled. Writes started while it waits are left for the next `flush()`. `logger.close()` runs `flush()`, then calls each sink's `close()` (when it has one) once, in list order, waiting for each before the next, and returns the same promise when called again. A `flush` or `close` that throws or rejects is handled like a failed `write` and shares that sink's report once flag. The logger keeps no closed state: a log call after `close()` still reaches the sinks, and a sink that fails then is handled by AC-11. The console sink writes each line at once and has no `flush` or `close`.
- **AC-13 (sink contract, fake, and suite)**: `LogSink` is `{ write(record), flush?(), close?() }`. `ala-js/testing` exports `fakeLogSink()`, a memory sink with `records`, `flushed`, `closed`, and `clear()`, and `logSinkConformance(label, create)`, a suite with rules S1 to S5 (see the design). `consoleSink` and `fakeLogSink` both pass it. The runs live in `packages/ala-js/tests/conformance/console-sink.test.ts` and `fake-log-sink.test.ts`, as the `testing` README asks for drivers inside `ala-js`.
- **AC-14 (framework errors)**: `createApp`, `bunEngine`, and `serve` each accept an optional `logger`. With one, the six places that call `console.error` today call `logger.error` instead, with the messages and fields in the table under "Framework call sites", and never call `console.error`. After a stop signal, `serve` awaits `logger.flush()` before it calls `process.exit`. A kernel error for a request with a scope carries that scope's metadata (so its `requestId`), even though the error is handled after the scope's `run` has returned. Without a logger, all six behave exactly as today. `serve` passes its logger to the default engine it creates.
- **AC-15 (reference app)**: the reference app creates one logger in `main.ts` from `LOG_LEVEL` and `LOG_FORMAT`, passes it to `createReferenceApp`, `createApp`, and `serve`, and hands it to the employee module under the `provide` key `logger`. `POST /employees` writes one `info` record `Employee created.` with `employeeId` and `module: "employee"`. Started with stdout piped, the app prints that record as one JSON line with the request's `requestId`. An invalid `LOG_LEVEL` or `LOG_FORMAT` stops startup through `loadConfig` with a message that names the setting. `app.stop()` closes the logger once, after the other singletons. The existing reference tests are updated as listed under "The reference app".
- **AC-16 (no cost when unused)**: importing `ala-js`, `ala-js/http`, or `ala-js/container` loads no file from `src/logging/` at run time. Importing `ala-js/logging` writes nothing, reads no environment variable, and creates no sink. `src/logging/` imports no other folder. The boundary check enforces the first sentence with a new rule 26: in `ala-js`, only `testing` may import `logging` with a run time import, and every other folder may use only `import type` (a mixed `import { type Logger }` counts as a run time import).
- **AC-17 (package facts)**: `ala-js/logging` is a subpath export with a `README.md` that opens with `Tier: 1` and carries the six package facts. It is not exported again from the root `ala-js`. The READMEs of `http`, `core`, and `testing` list `logging` under Dependencies. `bun run gate` and `bun run outside-view` pass.

## Decision

**Chosen option**: Option 1: our own small logger with structured records and a sink contract.

Ala ships `createLogger`, `consoleSink`, and the `LogSink` contract in `ala-js/logging`, built only on `process.stdout.write`, `Bun.enableANSIColors`, and `JSON.stringify`, with the request ID supplied by a context function instead of an import of the container.

## Rationale

Reasoning and options: see [rationale.md](./rationale.md).

## Feature design

### Where the code lands

| Path | Holds |
|---|---|
| `packages/ala-js/src/logging/contracts.ts` | `LogLevel`, `LogThreshold`, `LogFields`, `JsonValue`, `LogRecord`, `LogSink`, `Logger`, `LoggerOptions` |
| `packages/ala-js/src/logging/levels.ts` | `LOG_LEVELS`, `isLogThreshold`, the order |
| `packages/ala-js/src/logging/serialize.ts` | the one walk of AC-6, AC-7, and AC-8, and `DEFAULT_REDACT_KEYS` |
| `packages/ala-js/src/logging/logger.ts` | `createLogger` |
| `packages/ala-js/src/logging/console-sink.ts` | `consoleSink` and the two formats |
| `packages/ala-js/src/logging/index.ts`, `README.md` | the public surface and the six package facts |
| `packages/ala-js/src/testing/fakes/log-sink.ts` | `fakeLogSink` |
| `packages/ala-js/src/testing/conformance/log-sink.ts` | `logSinkConformance` |

`package.json` gains the `./logging` export in the same three condition form as `./http`. Tests sit next to the source they cover.

Tier and imports: `logging` is tier 1 and imports no folder. `http` and `core` import only the `Logger` type from `../logging/index.ts` with `import type`, so nothing is loaded at run time. `testing` imports `logging` for the fake and the suite.

### Data model

There is no stored data. The one value that crosses the contract is the record.

| Entity | Fields | Notes |
|---|---|---|
| `LogRecord` | `time: number`, `level: LogLevel`, `message: string`, `fields: Readonly<Record<string, JsonValue>>` | Frozen. Built once per call and shared by every sink. `fields` never holds the keys `time`, `level`, or `message`. |
| Logger state | threshold, sink list, context function, redaction list, clock, bindings, a set of pending write promises, a set of sinks already reported, a flag for the context report, the `close` promise | The root logger owns everything except bindings. A child holds its own bindings and a reference to the root state. |

There is no state machine. A logger has no closed state (AC-12).

### Public surface: `ala-js/logging`

```ts
export type LogLevel = "trace" | "debug" | "info" | "warn" | "error" | "fatal";
export type LogThreshold = LogLevel | "silent";
export const LOG_LEVELS: readonly LogLevel[]; // in order, frozen
export function isLogThreshold(value: unknown): value is LogThreshold;

export type JsonValue =
  | string | number | boolean | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export type LogFields = Readonly<Record<string, unknown>>;

export interface LogRecord {
  readonly time: number;
  readonly level: LogLevel;
  readonly message: string;
  readonly fields: Readonly<Record<string, JsonValue>>;
}

export interface LogSink {
  write(record: LogRecord): void | Promise<void>;
  flush?(): void | Promise<void>;
  close?(): void | Promise<void>;
}

export interface Logger {
  readonly level: LogThreshold;
  trace(message: string, fields?: LogFields | Error): void;
  debug(message: string, fields?: LogFields | Error): void;
  info(message: string, fields?: LogFields | Error): void;
  warn(message: string, fields?: LogFields | Error): void;
  error(message: string, fields?: LogFields | Error): void;
  fatal(message: string, fields?: LogFields | Error): void;
  isEnabled(level: LogLevel): boolean;
  child(fields: LogFields): Logger;
  flush(): Promise<void>;
  close(): Promise<void>;
}

export interface LoggerOptions {
  readonly level?: LogThreshold | undefined;          // default "info"
  readonly sinks?: readonly LogSink[] | undefined;    // default [consoleSink()]
  readonly context?: (() => LogFields | undefined) | undefined;
  readonly redact?: readonly string[] | undefined;    // default DEFAULT_REDACT_KEYS
  readonly now?: (() => number) | undefined;          // default Date.now
}

export const DEFAULT_REDACT_KEYS: readonly string[];
export function createLogger(options?: LoggerOptions): Logger;

export interface ConsoleSinkOptions {
  readonly format?: "json" | "pretty" | undefined;
  readonly color?: boolean | undefined;
  /** Whether the output is a terminal. Default: process.stdout.isTTY === true. */
  readonly isTTY?: boolean | undefined;
  /** Receives each finished line, with its trailing newline. Default: process.stdout.write. */
  readonly write?: ((line: string) => void) | undefined;
}
export function consoleSink(options?: ConsoleSinkOptions): LogSink;
```

### How one log call works

1. Compare the call's level with the threshold. Below it, return at once. If the root logger's "inside a call" flag is set, report once and return (AC-11). Otherwise set it, and clear it in a `finally` after step 7.
2. Call the context function inside a `try`. On a throw, report once (AC-11) and use no context fields. A result that is not a plain object is treated as `undefined`.
3. If the second argument is an `Error`, use `{ error: thatError }` as the call fields. If it is defined and is neither an `Error` nor a plain object, use `{ value: thatArgument }`.
4. Walk the context result and the call fields through `serialize` (AC-6 to AC-8). Bindings were walked when `child` ran.
5. Merge context, bindings, and call fields in that order. Rename a top level `time`, `level`, or `message` key by adding `_`.
6. Build and deep freeze the record with `time: now()`.
7. For each sink in order, call `write(record)` inside a `try`. If it returns a thenable, add it to the pending set, and remove it when it settles. A throw or a rejection goes to the once per sink report.

`serialize` is one recursive function that takes the value, the redaction list, the current depth, and the set of objects on the current path. The order of checks for a value is: primitive, `toJSON`, `Error`, `Map`, `Set`, array, other object. The whole body for one value runs inside a `try`, and a catch returns `[unreadable]`. Every object it builds is made with `Object.create(null)`. The redaction test runs on each key before its value is walked, so a redacted value is never read. Entries of the `redact` option are normalized the same way as keys (lower case, `_` and `-` removed) when the logger is created.

### Pretty format details

- Time: `HH:MM:SS.mmm` from the local time getters of `new Date(record.time)`.
- Colors, only when `color` is true, as ANSI SGR codes: the time and each `key=` dim (2), `TRACE` and `DEBUG` gray (90), `INFO` green (32), `WARN` yellow (33), `ERROR` and `FATAL` red (31), each followed by reset (0).
- Stack block: the `stack` text split on `\n`, each line indented two spaces, with every other control character written as its JSON escape. For a `cause` that also has a string `stack`, a line `  caused by:` and then its stack, indented the same way. A cause without a string `stack` is printed as `  caused by: ` followed by its JSON. The stack block is never colored.
- Of the error object's keys, `name`, `message`, `stack`, and `cause` are not printed again. `errors` (from an `AggregateError`) is printed as `error.errors=N`, where N is the length of the array. Every other key is printed as `key=value` on the first line under the field's key joined with a dot (for example `error.code=E_BUSY`).
- Only a top level field gets a stack block. An error object nested inside another value is written as JSON like any other object.
- Tests that assert an exact pretty line run with `TZ=UTC` set at the top of the test file (`process.env.TZ = "UTC"` before the first `Date` is made).

### Sink conformance: `logSinkConformance(label, create)`

`create()` returns `{ sink, written(): number | Promise<number> }`, where `written` is the number of records the target has received.

| Rule | A sink must |
|---|---|
| S1 | Accept a record of every level, with nested objects, arrays, `null`, and an error object in `fields`, without throwing or rejecting. |
| S2 | After `flush()` (when present) has settled, report `written()` equal to the number of `write` calls. |
| S3 | Accept 100 `write` calls made without awaiting, then `flush()`, and report 100. |
| S4 | Leave a deep frozen record untouched (the suite passes frozen records, so a sink that mutates one throws under strict mode and fails S1). |
| S5 | Allow `close()` (when present) to be called twice, with the second call settling without an error. |

`fakeLogSink()` returns `LogSink & { readonly records: readonly LogRecord[]; readonly flushed: number; readonly closed: number; clear(): void }`. It has both `flush` and `close`, and each fake is independent.

### Framework call sites

Each option is `readonly logger?: Logger | undefined`: on `CreateAppOptions` and `KernelOptions`, on a new `BunEngineOptions` argument of `bunEngine(options?)`, and on `ServeAppOptions`. `path` is `new URL(request.url).pathname`, never the query string.

| Place today | With a logger |
|---|---|
| `kernel.ts`, unexpected error from a handler, validation, or body read | `logger.error("Request failed.", { ...metadata, method, path, error })`. In an app without scopes there is no metadata, so the fields are `method`, `path`, and `error` only. |
| `kernel.ts`, error while opening the scope or building its metadata | the same call, with no metadata |
| `kernel.ts`, scope dispose rejected | `logger.error("Request scope dispose failed.", { ...metadata, method, path, error })` |
| `bun-engine.ts`, `app.fetch` resolved to something that is not a `Response` | `logger.error("app.fetch did not resolve to a Response.", { error })` with the same `TypeError` as today |
| `bun-engine.ts`, `app.fetch` threw or rejected | `logger.error("app.fetch failed.", { error })` |
| `bun-engine.ts`, the `Bun.serve` error handler | `logger.error("The server could not send a response.", { error })` |
| `serve.ts`, each stop failure after a signal | `logger.error("Stop step failed.", { error })` |

The table has seven rows for six call sites, because the first two rows share the kernel's one `errorResponse` function, which gains the request and the optional metadata as arguments. `metadata` is the plain object the kernel passed to `scopes.scope(...)`, kept in a local variable. An `HttpError` is still an expected outcome and is not logged. Responses do not change: the `500` body stays bare.

### The reference app

- `config.ts`: the schema gains `LOG_LEVEL` (optional, `v.picklist([...LOG_LEVELS, "silent"], rule)` so the type narrows to `LogThreshold`, case sensitive, rule text `must be one of trace, debug, info, warn, error, fatal, silent.`, default `info`) and `LOG_FORMAT` (optional, `v.picklist(["json", "pretty"], rule)`, case sensitive, rule text `must be json or pretty.`, no default). `map` adds `log: { level, format }`, where `format` may be `undefined`.
- `main.ts`: after `loadReferenceConfig()`, it creates `createLogger({ level: config.log.level, sinks: [consoleSink(config.log.format === undefined ? {} : { format: config.log.format })], context: scopeMetadata })`, then `const app = await createReferenceApp({ logger })`, then `serve(app, { ...config.http, logger })`. A failed build goes through the existing `fail` helper. The `Listening on ...` line stays a plain `console.log`, because it is the program's own output and existing tests read it.
- `app.ts`: `createReferenceApp` gains the option `logger?: Logger`, with the default `createLogger({ sinks: [], context: scopeMetadata })`, so existing tests stay silent. It passes the logger to `wiring(logger)` and to `createApp({ logger })`. The file no longer exports a prebuilt `app`, so importing it has no side effect.
- `wiring.ts`: `wiring(logger = createLogger({ sinks: [] }))` binds `LoggerToken = token<Logger>()("logger")` first, as a singleton with `make: () => logger` and `dispose: (log) => log.close()`. Bound first with no needs, it is created first and disposed last.
- Test edits: `wiring.test.ts` expects the `provide` keys `["logger", "idMaker", "employees", "auditLog"]` and keeps its bare `wiring()` calls. The `boot()` environment in `main.test.ts` sets `LOG_LEVEL` and `LOG_FORMAT` to empty strings, so a developer's shell cannot change the output. The `main.test.ts` test that imports `app.ts` and expects no port and no output still holds, and its comment is updated: the import no longer builds an app.
- `modules/employee`: `setup({ employees, logger })` makes `const log = logger.child({ module: "employee" })` and passes it to the routes. The `POST /employees` handler calls `log.info("Employee created.", { employeeId: created.id })` after the store insert.

### Value sourcing

| Action | Value | Source |
|---|---|---|
| Any log call | `time` | The `now` option, else `Date.now()`, read once per record |
| Any log call | `level` | The method that was called |
| Any log call | `requestId` and other request fields | The `context` option. In the reference app that is `scopeMetadata` from `ala-js/container`, whose store the kernel fills from `scopeMetadata(request)` or `{ requestId: crypto.randomUUID() }` (spec 0005) |
| Any log call | Which keys are hidden | The `redact` option, else `DEFAULT_REDACT_KEYS` |
| `consoleSink` | Format | The `format` option, else the `isTTY` option, else `process.stdout.isTTY === true` read when the sink is created |
| `consoleSink` | Color | The `color` option, else `Bun.enableANSIColors` read when the sink is created (Bun derives it from the terminal, `NO_COLOR`, and `FORCE_COLOR`) |
| `consoleSink` | Where a line goes | The `write` option, else `process.stdout.write(line)` |
| Kernel error | `requestId` | The metadata object the kernel built for that request, spread into the call fields |
| Kernel error | `method`, `path` | `request.method` and `new URL(request.url).pathname` |
| Reference app | Threshold and format | `LOG_LEVEL` and `LOG_FORMAT`, validated once by `loadConfig` (spec 0006) |
| Reference record | `employeeId` | The `id` of the employee the store returned |
| Reference record | `module` | The binding given to `logger.child` in the module's `setup` |

### Key invariants

- A sink only ever receives frozen, plain JSON data that has already been redacted. A custom sink cannot leak what the logger hid.
- A log call never throws, never rejects, and never awaits.
- A call below the threshold costs one comparison.
- `ala-js/logging` reads no environment variable and imports no other folder. Nothing in it runs at import.
- There is no global logger and no global level. Two loggers in one process are independent, and so are two fakes.
- One record is one line in JSON format.

### Security model

- There are no users or roles. The trust line is between the process and everyone who can read its output.
- Three layers keep secrets out: a `Secret` prints as `[redacted]` through `toJSON`, keys on the redaction list are replaced at any depth, and the kernel logs the path without the query string.
- Redaction is by key name only. A secret placed in the message text, or under a key that is not on the list, is written as is. The README says so plainly.
- Field values and messages cannot break the line structure: JSON format escapes them, and pretty format escapes control characters, so a logged value cannot forge a second line or send terminal escape codes.
- Stacks are written to logs and never to HTTP responses.
- No request header is read, so a client cannot choose or forge a request ID (unchanged from spec 0005).
- No regulated data scope applies to the framework itself. Audit logging is scope 037 and is not built on this logger's guarantees.

### Configuration required

`ala-js/logging` needs none. The reference app adds two optional settings to its own schema:

- `LOG_LEVEL`: the threshold. Default `info`.
- `LOG_FORMAT`: `json` or `pretty`. Unset means pretty on a terminal and JSON otherwise.

### Critical test scenarios

- Happy path: `createLogger({ sinks: [fake], now })`, one `info` call, and the fake holds one frozen record with the exact time, level, message, and fields. Verifies **AC-1**, **AC-3**.
- Threshold: a `debug` call under `info` calls neither the context function nor the sink, and a getter in its fields is never read. `silent` writes nothing. A bad `level` throws the exact `TypeError`. Verifies **AC-2**.
- Merge order and reserved keys: context, bindings, and call fields with one shared key, plus a field named `level`. Verifies **AC-3**, **AC-4**.
- Interleaving: the reference app's two request test, extended so both paused requests log, and each record carries its own `requestId`. A record written outside a request has none. Verifies **AC-5**.
- Safe values: one record with a `Secret` inside a config object, a `bigint`, a `Map`, a `Set`, a cycle, depth 9, a throwing getter, a `toJSON` that returns its own object, a Proxy whose `ownKeys` trap throws, and a `__proto__` key. Verifies **AC-6**.
- Errors: an error with a `cause` and an own `code`, and an `AggregateError`. Verifies **AC-7**.
- Redaction: `currentPassword`, `access_token`, `Set-Cookie`, a nested `authorization`, `refreshTokens`, `tokenCount` left alone, a custom list, an empty list, and the `TypeError` for the entries `""` and `"_"`. Verifies **AC-8**.
- JSON line: exact output for a fixed clock, including a message with a newline staying on one line. Verifies **AC-9**.
- Pretty line: exact output with `color: false`, a stack block with a cause, an escaped control character in the message and in a stack line, an empty string value, a line with no fields, and the default format chosen through the `isTTY` option. Verifies **AC-10**.
- Failure case: a sink that throws and one that rejects, next to a healthy fake. The fake gets every record, `console.error` is called once per bad sink, and the caller sees no error. A throwing context function is reported once. A sink that logs through the same logger from inside `write` does not recurse, and the healthy fake gets the outer record once. A `console.error` stubbed to throw does not reach the caller. Verifies **AC-11**.
- Flush and close: a sink whose writes resolve late. `flush()` waits for them, `close()` calls each sink's `close` once, and a second `close()` returns the same promise. Verifies **AC-12**.
- Contract: `logSinkConformance` run for `fakeLogSink` and for `consoleSink` in both formats with a collecting `write`. Verifies **AC-13**.
- Framework: a route that throws, with scopes and a fake sink, gives a bare `500` and one `Request failed.` record with the request's `requestId`, `method`, and `path`, and `console.error` is not called. The same test without a logger still calls `console.error`. The engine conformance suite still passes for `bunEngine()`. It is not run for an engine with a logger, because its bare `500` check asserts on `console.error`. Instead `bun-engine.test.ts` gains one test: with `bunEngine({ logger })` and a fake sink, an app that throws, one that rejects, and one that resolves to a value that is not a `Response` give three records and no `console.error` call. A `serve` test with a spawned fixture proves a stop failure is logged and flushed before exit. Verifies **AC-14**.
- Reference app: spawn `main.ts` with stdout piped, `POST /employees`, and read one JSON line with `Employee created.`, `employeeId`, `module`, and a `requestId`. A bad `LOG_LEVEL` exits with code 1 and names the setting. `app.stop()` closes the logger once, after the store. Verifies **AC-15**.
- Outside view: the packed package resolves `ala-js/logging`, and boundary rule 26 has a passing case and a failing fixture (a run time import of `logging` from `http`). Verifies **AC-16**, **AC-17**.
- Auth and permission: not applicable, there are no callers with different rights.

## Build plan

Order follows Tracer Bullet: step 1 is one thin thread from a handler in the reference app to a record with a request ID, and the later steps thicken it. Scope [005](../../scope/005-configuration.md) is built first, because steps 3 and 8 use `secret` and `loadConfig`.

1. [x] The thin thread: `contracts.ts`, `levels.ts`, and a first `createLogger` (threshold, record, merge order, `context`, sinks called in order), plus `fakeLogSink` in `ala-js/testing`. In the reference app: `wiring(logger)`, the `logger` key in `provide`, the employee module's `Employee created.` record, the interleaving test, and the `wiring.test.ts` key list. Satisfies **AC-1**, **AC-3**, **AC-5**, part of **AC-15**
2. [x] `consoleSink` with the JSON format and the `write` option, the `./logging` subpath export, and `main.ts` creating the logger (with fixed defaults for now) and building the app itself, with the `main.test.ts` edits. Satisfies **AC-9**, part of **AC-15**, part of **AC-17**
3. [x] `serialize.ts`: safe values, errors, and key redaction, with the `Secret` test. Satisfies **AC-6**, **AC-7**, **AC-8**
4. [x] `child`, `isEnabled`, `level`, the `silent` threshold, level validation, `LOG_LEVELS`, and `isLogThreshold`. Satisfies **AC-2**, **AC-4**
5. [x] Failure handling (failed sinks, a failed context function, nested calls), `flush`, and `close`, and the logger singleton's `dispose` in the reference wiring. Satisfies **AC-11**, **AC-12**, part of **AC-15**
6. [x] The pretty format, the default format from `isTTY`, and colors. Satisfies **AC-10**
7. [x] The optional `logger` on `createApp` and the kernel, `bunEngine`, and `serve`, with the call site table, the flush in `serve` before exit, and the direct engine test. Update the `http` and `core` READMEs. Satisfies **AC-14**
8. [x] `logSinkConformance` and its runs under `tests/conformance/`, boundary rule 26, `LOG_LEVEL` and `LOG_FORMAT` in the reference config, the `logging` README, the outside view check, and a "Log output" row in the Bun behaviors table of `docs/js-bun-idioms.md` from the probe log in rationale.md. Satisfies **AC-13**, **AC-15**, **AC-16**, **AC-17**

## Consequences

**Positive**:

- Every later scope has one way to report what it does, and its tests can assert on records with a fake.
- The Done when line is met with no service and no dependency: levels, two formats, a replaceable sink, and per request IDs.
- Secrets are hidden by default at three layers, and custom sinks cannot bypass that.
- An app that never logs loads no logging code and behaves exactly as before.

**Negative / tradeoffs**:

- We own a logger. It is small, but its walk over field values is code that must stay correct and fast enough. It has not been benchmarked. Scope 038 should measure it.
- Each record is walked and copied before any sink sees it, even when the only sink would have serialized it anyway. This buys the redaction guarantee at some cost per line.
- Redaction by key name gives false comfort if developers put secrets in message text. Over matching (a harmless key that ends in `token`) can also hide a useful value.
- An app without scopes gets no request ID in its logs. That is the price of keeping the flat default path free of `AsyncLocalStorage`.
- The logger is passed twice in `main.ts`: once to the framework and once to modules through `provide`. Scope 007 may fold these into one. Update from [spec 0008](../0008-application-lifecycle-and-providers/index.md): `bootApp` takes it once, the reference `LoggerToken` is removed, and the booted app closes it last.
- The console sink writes with `process.stdout.write` on every line. Under very heavy logging to a slow pipe this can hold the event loop. A buffered sink is possible through the contract but is not shipped.
- There is no size limit on a record, no sampling, no per sink level, and no file sink.
- When the reader of stdout goes away (a closed pipe), `process.stdout.write` does not throw. Bun raises an `error` event on `process.stdout` later, and with no listener the process prints the error and exits with code 1 (probed, see rationale.md). The console sink registers no listener, because a listener on a process global is state it does not own. An app that must outlive its log reader adds its own listener.
- A sink with a real `close` may miss the stop failure lines that `serve` writes after `app.stop()`. The console sink is not affected.

**Neutral**:

- `http` and `core` gain a type only dependency on `logging`. All three are tier 1 and there is no cycle.
- `bunEngine` gains an optional argument. The `HttpEngine` contract does not change.
- The reference app's `app.ts` stops exporting a prebuilt `app`, and `main.ts` builds it.
- The field names are `time`, `level`, and `message`. Scope 036 maps them to OpenTelemetry names inside its own sink.
- Spec 0005's rule that only apps with scopes get a `requestId` is unchanged.

## Updates to earlier specs

These are small and are recorded here instead of editing the older specs.

- Spec 0001, stack table, Observability row: metrics and traces still travel on `node:diagnostics_channel`. Logs do not. They reach `@ala-js/opentelemetry` through a `LogSink` that scope 036 writes.
- Spec 0001, dependency rules: rule 26 is added (AC-16).
- Spec 0004 AC-7 and AC-12, and spec 0005 AC-10: these errors go to `console.error` only when no logger was given. With a logger they go to `logger.error`, which the console sink writes to stdout.
- Spec 0004, reference app layout (`app.ts` builds and exports the app): `app.ts` now exports only `createReferenceApp`, and `main.ts` builds the app. Importing `app.ts` still opens no port and reads no environment variable.

## Follow-up

- [ ] Scope 005 must be built before step 3 of the build plan. If it is not, the `Secret` test uses any object with a `toJSON` method and is tightened later.
- [x] Scope 007: replace the remaining `console.error` in the reference `main.ts` `fail` helper if startup gets a logger, decide whether `serve` or a lifecycle hook closes the logger, and fold the two logger hand offs into one. Decided in [spec 0008](../0008-application-lifecycle-and-providers/index.md).
- [ ] Scope 009: a per request line (method, path, status, duration) as a kernel event, off by default.
- [ ] Scopes 013 and 030: trusting or echoing a request ID header, and the correlation ID in `500` responses.
- [ ] Scope 014: the CLI's own logger should send all levels to stderr, which needs a `stream` or `write` choice on the console sink (the `write` option already allows it).
- [ ] Scope 036: an OpenTelemetry sink in `@ala-js/opentelemetry` that maps records to log records, and trace and span IDs through the same context function.
- [ ] Scope 037: audit logging needs delivery guarantees this logger does not give. Do not build it as a plain sink without deciding that.
- [ ] Scope 038: benchmark a log call with the console sink and with a disabled level.
- [ ] Not built, enroll if an app asks: a file sink with rotation, a per sink level, sampling, and a size cap per record.
- [ ] While asking the questions I said eight `console.error` calls would be replaced. The source has six call sites, listed in the table above. The other matches were README text.
