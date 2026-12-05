# Review, claude/relaxed-curran-6574c2, 2026-12-05

**Reviewed by**: Claude Sonnet 5.5 (author model not stated)
**Scope**: 16 files, branch vs main (merge base 32078da)
**Verdict**: Changes requested

## Summary

The change ships the HTTP boundary contracts, `bunEngine`, the engine conformance suite with a self test, the outside view extension, and boundary rule 24. It is tidy, matches spec 0003 closely, and the checks are strong: I confirmed that broken engines (leaks the error, never logs, buffers, stops early, stops without refusing) each fail on the intended assertion. `bun run gate` and `bun run outside-view` pass, and `bun test --parallel` passed 6 of 6 repeated runs with no flakes. The headline problem is that `bunEngine` leaves Bun's own `development` and `error` defaults in place, so a failure that happens after `app.fetch` returns (a reused Response) bypasses the E4 safety net and leaks a Bun debug page.

## Major

### 🟠 Bun's own error page and NODE_ENV-dependent defaults bypass the E4 safety net, `packages/ala-js/src/http/bun-engine.ts:53`

**Problem**: `Bun.serve` is called with only `port`, `hostname`, and `fetch`. The `answer()` wrapper only guards what `app.fetch` throws or resolves to. When `app.fetch` resolves to a real `Response` that Bun then cannot send, Bun's own handler answers. I probed this by returning a `Response` whose body was already read (an easy app bug: a cached or reused Response). Result with NODE_ENV unset: status 500, `content-type: text/html`, a roughly 50 KB HTML debug page, and the error is logged by Bun, not through `console.error` from the engine. With `NODE_ENV=production` the body is `Something went wrong!` instead. Neither is the bare `text/plain` `Internal Server Error` that AC-4, rule E4, and the Security model require ("never sends an error message or stack trace to the client"). A stream that errors after headers also depends on Bun's behavior, but that is documented as a reset and is fine.
**Why it matters**: Information disclosure in the default configuration (development mode is on whenever NODE_ENV is not `production`), and behavior that differs by environment variable, which contradicts rule E6 ("serving reads no environment variable"). The conformance suite cannot catch it because no check serves a spent Response.
**Suggested fix**: Pass `development: false` and an `error` handler that logs with `console.error` and returns the same `failure()` response, so Bun's page can never reach a client. Add a native engine test (and, if the contract wants it, a suite check) that serves a Response with a consumed body and expects the bare 500.

## Minor

### 🟡 Bun's default idle timeout silently cuts long requests in production mode, `packages/ala-js/src/http/bun-engine.ts:53`

**Problem**: With `NODE_ENV=production` I held a response for 12 seconds and the client got `ECONNRESET` (Bun's default `idleTimeout` is 10 seconds). With NODE_ENV unset the same request completed. This breaks AC-5's "a request in flight when `stop()` was called still receives its full response" and the "a request that never finishes holds stop() forever" statement for anything slower than 10 seconds, and it affects idle streams (future SSE) too.
**Why it matters**: A behavior difference between development and production that nothing in the spec or README documents. The spec assigns timeouts to scope 007, so the engine should not impose one by accident.
**Suggested fix**: Set `idleTimeout: 0` explicitly (or document the 10 second limit in the http README and spec as a known default until scope 007), and keep the choice independent of NODE_ENV.

### 🟡 stop() and bad-port checks were only probed on macOS; CI is ubuntu, `packages/ala-js/src/testing/conformance/http-engine.ts:288`

**Problem**: The probe log and my runs are macOS. The graceful stop check relies on a refused connection immediately after `stop()` (line 307) and a taken port rejecting (line 251). Linux socket behavior (SO_REUSEADDR, listener close timing) was not observed, and CI has not run on this branch.
**Why it matters**: A red or, worse, flaky CI on first push. Not a code defect I can show.
**Suggested fix**: Confirm the first Linux CI run before treating the suite as stable, and note the OS of the probes in the rationale probe log.

### 🟡 A hung stop() masks the useful failure message and leaks the server, `packages/ala-js/src/testing/conformance/http-engine.ts:47`

**Problem**: `withServer` awaits `running.stop()` in `finally` with no timeout. If an engine's `stop()` never resolves, the check's own `within(stopping, 2_000, "stop() did not resolve within 2 seconds")` error is replaced by the generic "timed out after 5000ms" from `test()`, because the `finally` blocks forever. The server also stays open until the process exits. Similarly, `heldResponse` (line 287) is a floating promise that can reject unhandled if the check fails before it is awaited.
**Why it matters**: Diagnostics for adapter authors on exactly the failure the suite exists to find; a possible "unhandled error between tests" for a failing engine.
**Suggested fix**: Bound the final `stop()` in `withServer` with `within` (and swallow or report it without hiding the original error), and attach a no-op catch to `heldResponse` that the later `await` still observes.

### 🟡 "Nothing left listening" is not verified for a taken port, `packages/ala-js/src/testing/conformance/http-engine.ts:249`

**Problem**: After the taken-port `serve` rejects, the check only fetches the first server, which proves the first server still works, not that the rejecting engine left no second listener (AC-4 and E7). The bad-port branch is covered by `expectServeRejects` only in the sense that a started server is stopped and fails the check.
**Why it matters**: An engine that rejects but leaks a listener (for example on a different interface) passes.
**Suggested fix**: Accept as is, or add an assertion that serving on the same port again after stopping the first succeeds, which proves nothing from the failed attempt is still bound.

### 🟡 Self test asserts "some error", not the matching one, for four of six broken engines, `packages/ala-js/src/testing/conformance/http-engine.test.ts:84`

**Problem**: Lines 84, 97, 109, 119 use bare `.rejects.toThrow()`. AC-7 asks that each broken engine make the matching check reject. I confirmed today that each fails for the intended reason, but a later change to the suite (a typo, a changed spy) could make these pass for the wrong reason.
**Why it matters**: The self test is the proof that the suite can fail; it should pin why.
**Suggested fix**: Give the failing assertions distinct messages (or use `expect(...).toThrow(/pattern/)` on the specific field, such as the body text, the log count, or the `stopped` flag) like the stream and bad port tests already do.

### 🟡 AC-1 vendor name pattern misses common vendor types, `scripts/outside-view.ts:27`

**Problem**: The pattern is the one AC-1 mandates, so this is a spec gap, not a deviation. I confirmed it hits `Server<undefined>` and `Bun.` but not `ServerWebSocket`, `BunFile`, `Subprocess`, `SQL`, a bare `Bun`, or `/// <reference types="bun" />`. A vendor type can reach `dist/http/*.d.ts` that way. The glob also covers only `dist/http/*.d.ts`, not subfolders.
**Why it matters**: The AC-1 guard is easy to bypass accidentally; the real protection today is that signatures name only contract types.
**Suggested fix**: Additionally fail when any `dist/http` declaration imports or references the module `"bun"` (`from "bun"`, `import("bun")`, `types="bun"`), and recurse into subfolders. Update the spec pattern to match.

### 🟡 Child step pipes can hang past the timeout, `scripts/outside-view.ts:85`

**Problem**: `Bun.spawn({ timeout })` signals only the direct child. `bun run build` spawns `tsc`; if the timeout kills `bun`, the grandchild can keep the stdout and stderr pipes open and `Promise.all` waits for the stream reads, so the 30 second guarantee does not hold. Also, any `signalCode` (such as a crash with SIGSEGV) is reported as a timeout.
**Why it matters**: A hung CI job instead of a clear failure, in the rare case the timeout fires. The message can mislead.
**Suggested fix**: Race the output reads against `child.exited` plus a short grace, or kill the process group; report `signalCode` without claiming a timeout unless the elapsed time reached the limit.

## Nits

- ⚪ `scripts/boundaries/rules.ts:4`, the header comment now wraps awkwardly ("...from spec 0002\n// and 24 from spec 0003,\n// so a message"); reflow it.
- ⚪ `packages/ala-js/src/http/bun-engine.ts:15`, `describeValue` calls `value.constructor?.name`, which can throw for a hostile Proxy. It is inside the `try`, so the result is still a bare 500; fine, but a comment would save the next reader the thought.
- ⚪ `packages/ala-js/src/testing/conformance/http-engine.ts:231`, the `>= 3` console.error count would also pass if the engine logs something unrelated three times; asserting that the secret text appears in a logged value would pin E4's "writes the error" more tightly.

## Strengths

- The suite is behavior driven and discriminating: I mutated engines (leak, no log, buffer, early stop, stop that never refuses) and each failed on the right assertion, with no flakes over six parallel runs.
- Good test design details: per check ports on `127.0.0.1`, gates instead of sleeps for the stream and held request, `connection: close` for the refused request, `expectServeRejects` stopping a stray server before failing, and a source level test that the suite's `http` import is `import type`.
- `bunEngine` is small and follows E1 to E8: no routes, a fresh `Request` untouched, port validation before binding, a memoized `stop()` returning the same promise, and error logging that reports only the kind of a non Response value.
- Boundary rule 24 mirrors rule 6's shape, and its three tests cover failing, `import type`, and the passing cases (core, tier 2, a test file, a tier 1 folder that does not import `http`).
- `outside-view.ts` now fails loudly (required steps, a distinct timeout error, exact two line stdout) and the strict app with `exactOptionalPropertyTypes` type checks.

## Test coverage

Configured. The engine is covered by the shared suite (7 checks), the self test (6 broken engines plus order, export surface, and `import type` assertions), and native detail tests (public surface, independent servers, localhost url, `hostname: undefined`, port edge values, memoized stop, non Response logging, thrown non Error). Rule 24 has three temp workspace tests. Gaps: a Response that Bun cannot send (the Major above), idle timeout behavior, `checkVendorNames` (the pattern and glob have no test), and the first Linux CI run.

## Re-review 1

**Scope**: commit 74b0b1e (`git diff efeaf04..74b0b1e`, 7 files). **Overall verdict**: Approve with nits. The Major is resolved and re-probed, no new blocker or major was introduced, and the open items are acknowledged minors.

Evidence: `bun run gate` passes (169 tests), `bun run outside-view` passes, and `bun test --parallel` passed 5 of 5 repeated runs with no flakes. The worktree is clean apart from the findings file.

### Verdict per finding

| Finding | Verdict | Notes |
|---|---|---|
| Major: Bun error page bypasses E4 (`bun-engine.ts`) | Resolved | I re-ran my spent-Response probe against the new engine with NODE_ENV unset, `production`, and `development`. All three answer `500`, `text/plain`, body `Internal Server Error`, and the error goes through the engine's `console.error`. A second request on the same server (`/ok`) is served normally. The pre-fix engine returned a 50 KB `text/html` page in the unset case, so the handler is what fixes it. The new native test spawns a child per NODE_ENV with `console.error` silenced and asserts empty stderr, which also proves Bun prints nothing of its own. The reason for not setting `development: false` (it turns on port reuse, so a taken port no longer rejects) is sound and is recorded in a code comment. |
| Minor: idle timeout | Accepted (documented) | Re-probed with a 12 s silent handler: the client gets `ECONNRESET` at about 12 s in unset, `production`, and `development` alike, and Bun warns that it "timed out a request after 10 seconds". The coordinator's claim holds for the fixed engine. One correction to my own finding: the pre-fix engine did survive 12 s with NODE_ENV unset (I measured 200 at 12.0 s). Adding the `error` handler is what made the timeout apply in development too, so behavior is now environment independent, which is better. The README Contracts note states the 10 s limit and defers the decision to scopes 007 and 009. |
| Minor: Linux and CI unverified | Open (unfixable here) | Not changed and cannot be verified on this machine. Confirm on the first ubuntu CI run. |
| Minor: hung stop() masks the message, floating `heldResponse` | Resolved | `withServer` bounds the final stop with `within(..., 2_000)`, and swallows that error only when the check already failed, so the original failure surfaces. `heldResponse.catch(() => {})` removes the unhandled rejection. Not exercised by a self test for a stop that never resolves, which is fine for a minor. |
| Minor: taken port leak not asserted | Declined, accepted | Re-serving on the freed port can race with other parallel test processes, so the author's reason is valid. The residual gap (an engine that rejects but leaves a listener elsewhere) is small. |
| Minor: bare `.rejects.toThrow()` in the self test | Resolved | The suite now throws named messages through `ensure()` (bare 500, Set-Cookie, real port, stop in flight, refused request), and the self test matches those strings. I ran the mutants in the first review; each still fails for the intended reason. |
| Minor: AC-1 regex gaps | Resolved (with a nit) | `VENDOR_MODULE` flags `from "bun"`, `import("bun")`, and `types="bun"`, and the glob is now `**/*.d.ts`. The spec's AC-1 still states only the original pattern, so the script now does more than the spec says (see nit). |
| Minor: pipes outlive the timeout, misleading signal text | Resolved (with a nit) | Output reads race a 2 s grace after the child exits, and the message says "timeout" only when elapsed time reached 30 s. See the nit about the pending grace timer. |
| Nits (rules.ts comment, `describeValue` comment, secret in at least 2 logged values) | Resolved | The log assertion is sound: the thrown and rejected errors carry the secret, and the non-Response path logs only the kind. |

### New nits

- ⚪ `scripts/outside-view.ts:96`, the `Bun.sleep(2_000)` grace timer is never cleared, so every step leaves a pending 2 s timer and the script can linger up to 2 s after printing its result. Clear it, or use an abortable timer.
- ⚪ `docs/specs/0003-core-contracts/index.md` (AC-1), the vendor module check in `outside-view.ts` goes beyond the spec text; the spec author should add it to AC-1 when next editing the spec (I did not touch the spec).
- ⚪ `packages/ala-js/src/http/bun-engine.test.ts`, the child-process test has a 4 s spawn timeout inside the default 5 s test timeout. On a very slow CI machine the child timeout leaves a confusing `JSON.parse` error on empty stdout. Optional: assert `child.exitCode` first for a clearer failure.
