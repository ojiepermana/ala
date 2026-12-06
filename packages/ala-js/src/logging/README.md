Tier: 1

# logging

One small logger with structured records and replaceable sinks, with no dependency and no outside service (spec 0007).

## Responsibility

`createLogger` turns each call such as `log.info("Employee created.", { employeeId })` into one frozen record and hands it to a list of sinks (a sink is the place a record is written, such as the console). Before any sink sees a record, every field value is made into plain JSON data, and the values of secret looking keys are hidden. A context function adds fields to every record; pass `scopeMetadata` from `ala-js/container` and each line carries the `requestId` of the request it was written in, even when requests overlap. `consoleSink` writes JSON lines in production and short readable lines on a terminal.

There is no global logger. You create one in `main.ts` and pass it on as a plain argument (spec 0003, W1 to W7). An app that never imports `ala-js/logging` loads none of this: the root export `ala-js` does not export it again, `http` and `core` use only its `Logger` type, and importing the subpath writes nothing, reads no environment variable, and creates no sink.

## Public API

Exported from the subpath `ala-js/logging`:

- `createLogger({ level?, sinks?, context?, redact?, now? })`: returns a frozen `Logger`. Defaults: level `info`, sinks `[consoleSink()]`, redaction `DEFAULT_REDACT_KEYS`, clock `Date.now`. Throws a `TypeError` on a level that is not one of the seven names, or on a `redact` entry that is not a string or is empty once lower cased with `_` and `-` removed. The `sinks` and `redact` lists are copied.
- `Logger`: `trace`, `debug`, `info`, `warn`, `error`, `fatal` (each `(message, fields?)`, where `fields` is a record or an `Error`), `level`, `isEnabled(level)`, `child(fields)`, `flush()`, and `close()`.
- `consoleSink({ format?, color?, isTTY?, write? })`: `format` is `json` or `pretty`; unset, it is `pretty` when `isTTY` (default `process.stdout.isTTY === true`) is true and `json` otherwise. `color` defaults to `Bun.enableANSIColors` and applies only to `pretty`. `write` receives each finished line; the default is `process.stdout.write`. Every level goes to stdout. Both defaults are read when the sink is created.
- `LOG_LEVELS` (the six levels in order), `isLogThreshold(value)`, and `DEFAULT_REDACT_KEYS`.
- Types: `LogLevel`, `LogThreshold`, `LogFields`, `LogRecord`, `LogSink`, `Logger`, `LoggerOptions`, `JsonValue`, `ConsoleSinkOptions`.

```ts
import { scopeMetadata } from "ala-js/container";
import { consoleSink, createLogger } from "ala-js/logging";

const logger = createLogger({ level: "info", sinks: [consoleSink()], context: scopeMetadata });
logger.child({ module: "employee" }).info("Employee created.", { employeeId: 1 });
// {"time":"2026-12-06T06:40:23.231Z","level":"info","message":"Employee created.","requestId":"…","module":"employee","employeeId":1}
```

Rules the signatures do not show:

- Levels run `trace` < `debug` < `info` < `warn` < `error` < `fatal`; `silent` writes nothing. A call below the threshold costs one comparison: it does not call the context function or read the fields.
- A record's `fields` merge the context result, then the child bindings, then the call's fields; later keys win. A top level `time`, `level`, or `message` is stored as `time_`, `level_`, or `message_`. An `Error` as the second argument counts as `{ error }`, and any other value that is not a plain object counts as `{ value }`.
- Values are walked once: `toJSON` is honored (a `Secret` from `ala-js/config` prints `[redacted]`, a `Date` its ISO text), a `bigint` becomes its decimal string, a `Map` an object, a `Set` an array, `NaN` and the infinities `null`. A cycle becomes `[circular]`, a value 9 levels deep `[truncated]`, and anything that throws while being read `[unreadable]`. An error becomes `name`, `message`, `stack`, its own properties, `cause`, and `errors` for an `AggregateError`.
- A key is redacted when its lower case form, with `_` and `-` removed, ends with an entry or an entry plus `s` (`currentPassword`, `access_token`, `Set-Cookie` match; `tokenCount` does not). The value is replaced without being read, at any depth.
- **Redaction is by key name only.** A secret in the message text, or under a key that is not on the list, is written as is. Never put a secret in a message.
- No call ever throws or rejects. A sink that throws or rejects is reported once on `console.error` and then stays quiet, and the other sinks still get the record. A context function that throws is reported once, and the record is written without its fields. A log call made from inside a sink or the context function is dropped, and reported once.
- `flush()` waits for writes pending when it was called, then each sink's `flush`. `close()` flushes, then closes each sink once, in order, and returns the same promise when called again. A logger has no closed state: a call after `close()` still reaches the sinks.
- JSON format: one line per record, `time` as ISO 8601 UTC, then `level`, `message`, and the fields. A newline in a value stays escaped on the same line. Among the fields, a key that looks like a whole number (such as `"404"`) comes first, because that is how JavaScript orders object keys; `time`, `level`, and `message` always lead.
- A clock (`now`) that throws, or returns something that is not a time a `Date` can hold (such as `NaN`), is replaced by `Date.now()` for that record.
- Pretty format: `HH:MM:SS.mmm LEVEL message key=value ...` in local time. A simple word is written bare, anything else as JSON. An error field prints its stack on the next lines, indented two spaces, with `caused by:` for each cause. Control characters are escaped, so a value cannot forge a line or send terminal codes.
- When the reader of stdout goes away, Bun raises an `error` event on `process.stdout` later, and with no listener the process exits with code 1. The console sink adds no listener; an app that must outlive its log reader adds its own.

## Dependencies

None. It imports no other folder, and uses only `process.stdout`, `Bun.enableANSIColors`, and `JSON.stringify`.

## Contracts

`LogSink`: `{ write(record), flush?(), close?() }`. A sink receives a deep frozen record whose fields are already plain, redacted JSON data, so a custom sink cannot leak what the logger hid. `write` may return a promise; the logger tracks it for `flush`. That promise must settle: `flush` and `close` wait for it with no time limit, so a write that never settles makes them hang, and with them `serve`'s stop after a signal (it flushes before exiting) and an app stop that closes the logger. A network sink should give each write its own timeout. A sink that buffers writes must make them visible by the time its own `flush` settles (rule S3). The fake is `fakeLogSink()` and the suite is `logSinkConformance(label, create)`, both in `ala-js/testing`.

## Testing requirements

`logger.test.ts` covers records, levels, merge order, child loggers, failure handling, flush, and close; `serialize.test.ts` the value walk and redaction; `console-sink.test.ts` the exact JSON and pretty lines. `packages/ala-js/tests/conformance/console-sink.test.ts` and `fake-log-sink.test.ts` run the sink suite. `apps/reference/isolation.test.ts` proves two interleaved requests each log their own `requestId`, and `apps/reference/main.test.ts` reads the JSON line from the real boot. Boundary rule 26 checks that only `testing` imports this folder at run time.

## Compatibility policy

First sliced by spec 0007. The record shape, the JSON key order, the pretty layout, the default redaction list, and the report messages are user facing; change them only with a changelog entry. Scope 036 maps records to OpenTelemetry inside its own sink, without changing this contract. Adding an optional option or sink method is a minor change; removing or narrowing one is breaking and needs a migration note.
