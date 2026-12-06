# 0007. Logging: rationale

The build spec is [index.md](./index.md). This file holds the reasoning and is not needed during a build.

## Context

Every later scope needs to report what it does: the HTTP kernel, the database, the queue, the scheduler, and app code. Today the framework has six `console.error` calls (two in the kernel, three in the native engine, one in `serve`), each marked in an earlier spec as waiting for this scope. They print unstructured text, carry no request identity, and cannot be captured in a test without spying on a global.

The forces that shape the design:

- `ala-js` has no runtime dependency, and a new one needs a reason Bun cannot meet natively (spec 0001, AGENTS.md).
- Wiring is plain arguments. Mutable static facades and hidden lookups are ruled out (spec 0003, rules W1 to W7).
- The default path must stay flat and cheap. An app that selects nothing pays for nothing, and importing a module has no side effect (spec 0001, rule 11).
- The request ID already exists, but only for apps with scopes. It lives in the container's `AsyncLocalStorage` store, which is set only inside `scope.run` (spec 0005).
- Config promises that a `Secret` prints as `[redacted]` through `toJSON`, and asked this scope to honor it (spec 0006).
- The scope's Done when line asks for levels, a configurable format, a replaceable target, per request correlation under interleaving, and local output with no exporter or service.
- Metrics, tracing, and the OpenTelemetry bridge belong to scope 036, which subscribes from outside the main package.
- Every infrastructure contract ships a fake and a conformance suite (spec 0003).

Without a decision, each scope would invent its own reporting, and the request ID would stay unused outside the reference audit trail.

## Options considered

### Option 1: our own small logger with structured records and a sink contract

A `createLogger` function that turns each call into a frozen record and hands it to a list of sinks. A console sink with JSON and pretty formats ships built in. Request context comes from a function the app passes.

**Pros**:

- No dependency, and a surface small enough to read in one sitting.
- The sink receives data, not text, so a file, an HTTP shipper, and OpenTelemetry can each format it their own way.
- Redaction and safe conversion happen once, before any sink, so no sink can leak.
- The context function keeps `logging` free of the container.

**Cons**:

- We own and maintain the value walk, the redaction rule, and two formatters.
- It will not match the raw speed of a tuned library that writes from a worker.
- It lacks the ecosystem of ready made transports.

### Option 2: structured wrappers over `console`

Keep `console.log` and `console.error` as the output, and add a helper that prints `JSON.stringify({ level, message, ...fields })`.

**Pros**:

- The least code, and nothing new to learn.
- `console` in Bun already writes synchronously to stdout and stderr.

**Cons**:

- The output target is not replaceable, which the Done when line requires.
- No place to enforce redaction or safe conversion, so one `bigint` or cycle throws inside a log call.
- Tests must spy on a global, which breaks under parallel runs inside one file.

### Option 3: adopt an existing library behind an add on package

Ship `@ala-js/pino` or `@ala-js/logtape` and define only a thin `Logger` contract in the main package.

**Pros**:

- Mature, fast, and well known, with many transports.
- Less code of our own.

**Cons**:

- The main package would have a contract with no default implementation, so the first log line needs a second install. That breaks the one package first run.
- pino's speed comes from worker thread transports and a Node stream model that is not how Bun wants output written. LogTape is closer in spirit but is still a dependency for something about 300 lines can do.
- The framework's own errors would need a fallback logger anyway.

### Option 4: publish log events on `node:diagnostics_channel`

Every log call publishes to a channel, and subscribers (a console writer, a telemetry bridge) do the rest. This matches how scope 036 plans to do metrics and traces.

**Pros**:

- One mechanism for all telemetry.
- Fully decoupled producers and consumers.

**Cons**:

- Channels are process global, so two apps in one process (and parallel tests) share them, which is the mutable global state the wiring rules forbid.
- There is no natural place for a per logger level, bindings, or flush at shutdown.
- A log line that nobody subscribed to vanishes silently.

## Rationale

Option 1 is the only one that meets every item of the Done when line while keeping the two rules that matter most here: no dependency in the main package and no global state. Option 2 fails the replaceable target and cannot make a log call safe. Option 3 moves the default implementation out of the one package a new app installs. Option 4 makes logs depend on a process global bus, which the fake per app rule excludes.

The context function is the key call inside Option 1. The request ID lives in the container, and `logging` must not load the container for apps that do not use it. A function passed at creation costs one line in `main.ts`, lets any other source of context work (a queue job ID later, trace IDs in scope 036), and leaves both folders independent.

Converting and redacting before the sinks costs a copy per line, but it turns "secrets never appear in logs" from a habit into an invariant, which is the promise scope 005 made and scope 037 will test.

### The engineer's choices

These were asked and answered in the design conversation. Each matched the recommended option:

- Access: a plain argument through `provide`, no global.
- Correlation: a context function. The ID exists only for apps with scopes.
- Levels: six, plus `silent` as a threshold.
- Formats: JSON lines and pretty. Default pretty on a terminal, else JSON. All levels to stdout.
- Target: a sink object that receives the record, with optional `flush` and `close`.
- Call shape: message first, then fields. `child(fields)` for bindings.
- Redaction: a default key list that the app can replace. Errors keep their stack and cause.
- Framework: an optional `logger` on `createApp`, `bunEngine`, and `serve`. No per request line yet. No request ID header.
- Failure: swallow and report once. Level and format come from options, and the app maps its own environment.
- Sinks shipped: console and a memory fake. `logger.close()` is wired by the app.

### Smaller calls made while writing

Each has the pick, the reason, and the runner up.

- **Field names `time`, `level`, `message`.** Plain words that most collectors accept as defaults. Runner up: pino's `msg`, shorter but a private convention.
- **`time` is a number in the record and ISO text in JSON.** A number is cheap to make and lets a sink choose its own format. Runner up: ISO text in the record, which every sink would then have to parse.
- **Level is the name, not a number.** Readable in raw output, and OpenTelemetry maps from names. Runner up: pino style numbers, faster to filter but opaque.
- **Reserved field names get a trailing `_`.** Nothing is lost and nothing is silently overwritten. Runner up: nesting all fields under a `fields` key, which makes every query longer.
- **Redaction matches the end of a normalized key.** It catches `currentPassword` and `access_token` without catching `tokenCount`. Runner up: the name pattern of spec 0006 AC-5, which fits environment variable names but would hide common log fields such as `url`, `key`, and `author`.
- **An `Error` as the second argument becomes `{ error }`.** `log.error("failed", err)` is the most common slip, and silently logging an empty object would hide the error. Runner up: a type error only, which plain JavaScript callers would not see.
- **Depth limit 8 and `[circular]` markers.** A log call must end, and 8 covers real data. Runner up: no limit with cycle detection only, which lets one deep object produce a huge line.
- **No closed state on the logger.** `serve` logs stop failures after the app has stopped, so a logger that went quiet after `close()` would drop exactly those lines. Runner up: a closed flag with a `console.error` fallback, which is more states for no gain.
- **The kernel passes the request metadata explicitly.** It handles the error after `scope.run` has returned, where the context function sees nothing. Runner up: logging inside a second `scope.run`, which fails for a disposed scope.
- **`process.stdout.write` for output, colors from `Bun.enableANSIColors`.** Both were probed (below). Bun already folds the terminal check, `NO_COLOR`, and `FORCE_COLOR` into that one flag, so the sink reads no environment variable. Runner up: `Bun.stdout.writer()`, which buffers and then needs a flush before exit.
- **Pretty time is local, JSON time is UTC.** A person reads the first, a machine the second.
- **Not exported from the root `ala-js`.** The same choice spec 0006 made for config, so the root import stays small.
- **The reference app stops exporting a prebuilt `app`.** The logger needs the validated level, which only `main.ts` reads. Runner up: a mutable level on the logger, which adds state for one caller.

## Probe log

Run on Bun 1.4.5, macOS, 2026-12-06, from a throwaway script.

| Question | Result |
|---|---|
| Does `process.stdout.write(text)` work and keep order with `console.log`? | Yes. It returned `true`, and lines written by both appeared in call order. |
| Is output lost when `process.exit(0)` follows at once, with stdout piped? | No. 20000 lines of about 220 bytes each all arrived, for both `process.stdout.write` and `console.log`. |
| What is `process.stdout.isTTY` when stdout is not a terminal? | `undefined`, so the sink compares with `=== true`. |
| Does `Bun.enableANSIColors` exist, and what does it follow? | It is a boolean. It was `false` when piped, `false` with `NO_COLOR=1`, and `true` with `FORCE_COLOR=1` when piped. |
| Does `JSON.stringify` call `toJSON`? | Yes, for a class instance and for `Date`. |
| What does `JSON.stringify` do with an `Error`, a `bigint`, and a cycle? | An `Error` becomes `{}` (its fields are not enumerable). A `bigint` and a cycle each throw `TypeError`. This is why the logger walks values itself. |
| Does an `Error` expose `cause` and `stack`? | Yes. `stack` is a string, and `cause` is the object passed in. `AggregateError` has `errors`. |

| What happens when the reader of stdout goes away (a closed pipe)? | `process.stdout.write` does not throw. An `error` event with code `EPIPE` arrives on `process.stdout` later. With a listener the process carries on. Without one, Bun prints the error and the process exits with code 1. |
| Can `process.stdout.isTTY` be replaced in a test? | Yes, with `Object.defineProperty`, but the sink takes an `isTTY` option so no test needs to touch a global. |

Not probed: a real terminal (`isTTY === true`), which output stream `Bun.enableANSIColors` follows, and behavior under a slow pipe. The build should check the first two by hand once, and the third is noted under Consequences.

## Cross check

A read only pass on another model reviewed the draft on 2026-12-06 and found 18 gaps. The engineer chose to apply every recommended fix. The main ones: the engine conformance suite is not run with a logger, `serve` flushes before exit, nested log calls are dropped, `toJSON` is called once per value, any throw during the walk gives `[unreadable]`, stack lines are escaped in pretty format, redaction covers plurals and rejects empty entries, and boundary rule 26 enforces the type only imports.
