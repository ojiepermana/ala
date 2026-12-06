Tier: 3

# testing

The test assets every contract ships with: deterministic fakes and conformance suites.

## Responsibility

Holds the conformance suites that an implementation of a contract runs to prove it behaves as the contract says, and, as later contracts land, the fakes a test passes in place of real infrastructure. Today it holds the HTTP engine suite (spec 0003), the test signer (spec 0006), and the log sink fake and suite (spec 0007).

The file pattern every later contract follows:

| Thing | Where | Shape |
|---|---|---|
| Fake | `src/testing/fakes/<capability>.ts` | `fake<Name>()` returns a new instance each call, with no module level state. |
| Conformance suite | `src/testing/conformance/<contract>.ts` | `<contract>Conformance(label, create)` registers `bun:test` tests and reaches the capability through `import type` only. |
| Suite run for a driver inside `ala-js` | `packages/ala-js/tests/conformance/<driver>.test.ts` | Calls the suite with the driver's factory. |
| Suite run for an adapter package | `adapters/<vendor>/tests/conformance.test.ts` | Imports the suite from `ala-js/testing`. |

## Public API

Exported from the subpath `ala-js/testing`:

- `httpEngineConformance(label, createEngine)`: registers one `describe(label)` block with a test per check (a standard `Request` reaches the app, the `Response` comes back unchanged, the real port, the bare `500` safety net, bad and taken ports, graceful stop, and a streamed body). Each test has a 5 second timeout, serves on its own free port, and stops its server.

The list of checks in `conformance/http-engine.ts` is internal; the self test uses it.

- `fakeLogSink()`: a memory `LogSink` with `records`, `flushed`, `closed`, and `clear()` (which empties `records` and keeps the counters). Pass it to `createLogger({ sinks: [fake] })` and assert on the frozen records. Each call returns an independent sink.
- `logSinkConformance(label, create)`: registers one `describe(label)` block with rules S1 to S5 of spec 0007 (every level and a nested error object accepted, `written()` matches after `flush`, 100 writes without awaiting, frozen records left alone, `close` twice). `create()` returns `{ sink, written }`, the type `LogSinkUnderTest`.
- `testKey`: a constant, valid, clearly fake application key (`base64:` plus the base64 of the 32 ASCII bytes `ala-test-key-not-for-production!`). It is public, so never use it outside tests.
- `testSigner({ now? })`: a real signer from `ala-js/signing` on `testKey`. `now` returns milliseconds, so an expiry test moves the clock instead of waiting.

This subpath imports `bun:test` at runtime, so import it from test files only. Importing it starts no server and opens no port.

## Dependencies

- `http`: the engine contract the suite checks.
- `config`: `secret`, to wrap `testKey`.
- `signing`: `createSigner`, for `testSigner`.
- `logging`: the record and sink types for the fake and the suite.

## Contracts

None of its own. It checks the contracts of the folders it lists, through `import type` only.

## Testing requirements

`src/testing/conformance/http-engine.test.ts` proves the suite can fail: three broken engines (one leaks the error text, one buffers the stream, one resolves `stop` before the held request finishes) each make the matching check reject. A test there asserts the suite's import from the `http` folder starts with `import type`. `packages/ala-js/tests/conformance/bun-engine.test.ts` runs the suite against `bunEngine`. `src/signing/signing.test.ts` covers `testKey` and `testSigner`. `packages/ala-js/tests/conformance/console-sink.test.ts` and `fake-log-sink.test.ts` run `logSinkConformance` against `consoleSink` (both formats) and `fakeLogSink`.

## Compatibility policy

Suites are public API for adapter authors. A new check may be added in a minor release when the contract already requires the behavior; a check that tightens the contract ships with the contract change and a changelog entry.
