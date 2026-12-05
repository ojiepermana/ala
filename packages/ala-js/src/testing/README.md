Tier: 3

# testing

The test assets every contract ships with: deterministic fakes and conformance suites.

## Responsibility

Holds the conformance suites that an implementation of a contract runs to prove it behaves as the contract says, and, as later contracts land, the fakes a test passes in place of real infrastructure. Today it holds the HTTP engine suite (spec 0003).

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

This subpath imports `bun:test` at runtime, so import it from test files only. Importing it starts no server and opens no port.

## Dependencies

- `http`: the engine contract the suite checks.

## Contracts

None of its own. It checks the contracts of the folders it lists, through `import type` only.

## Testing requirements

`src/testing/conformance/http-engine.test.ts` proves the suite can fail: three broken engines (one leaks the error text, one buffers the stream, one resolves `stop` before the held request finishes) each make the matching check reject. A test there asserts the suite's import from the `http` folder starts with `import type`. `packages/ala-js/tests/conformance/bun-engine.test.ts` runs the suite against `bunEngine`.

## Compatibility policy

Suites are public API for adapter authors. A new check may be added in a minor release when the contract already requires the behavior; a check that tightens the contract ships with the contract change and a changelog entry.
