# COMPLETED: contracts-002 (run af-20261205-002)

Session contracts-002, branch `claude/relaxed-curran-6574c2`, worktree `/Users/ojiepermana/Worktrees/bun/relaxed-curran-6574c2`. Base `32078da` (contains spec 0003). Tree clean apart from the untracked `.agent-flow/`. Nothing pushed.

Target: spec 0003 (`docs/specs/0003-core-contracts/index.md`), scope 002. Spec status `Proposed` → `In Progress` and left there. The spec Build plan is a numbered list with no checkboxes, so nothing was ticked. Scope files untouched.

## Commits (on 32078da)

| Commit | What |
|---|---|
| 052fd92 | feat(scripts): boundary rule 24 plus its three temp workspace tests |
| f3236fd | feat(ala-js): `src/http` (contracts, `bunEngine`, README Tier 1), `src/testing` (suite, self test, README Tier 3), `tests/conformance/bun-engine.test.ts`, `exports` for `./http` and `./testing`, package README Public API and Contracts, outside view extension, spec status line |
| 0d2ac8c | test(ala-js): /test stage, native engine detail tests and three more broken engines |
| efeaf04 | docs(reviews): review findings |
| 74b0b1e | fix(ala-js): review fixes |
| e50a985 | docs(changelog): the CHANGELOG entry |
| 0e01b76 | fix: two re-review nits |
| 39f417c | docs(reviews): re-review 1 |

## Changed paths

All inside the owned set: `CHANGELOG.md`, `docs/reviews/2026-12-05-claude-contracts-002-relaxed-curran.md` (new), `docs/specs/0003-core-contracts/index.md` (status line only), `packages/ala-js/{README.md,package.json}`, `packages/ala-js/src/http/{README.md,contracts.ts,bun-engine.ts,bun-engine.test.ts,index.ts}`, `packages/ala-js/src/testing/{README.md,index.ts,conformance/http-engine.ts,conformance/http-engine.test.ts}`, `packages/ala-js/tests/conformance/bun-engine.test.ts`, `scripts/boundaries/{rules.ts,check.test.ts}`, `scripts/outside-view.ts`.

**Dependency and lockfile:** none. `bun install --frozen-lockfile` reports no changes; `bun.lock` and root `package.json` untouched. `ala-js` still has no runtime dependency. The tarball adds `src/http/*`, `src/testing/*`, `dist/http/*`, `dist/testing/*`; `tests/` and `*.test.ts` stay out.

## Decisions (auto, within spec 0003, no contract change)

1. **Error handler on `Bun.serve`** (review major): `bunEngine` passes `error(e) { console.error(e); return failure(); }`, so a `Response` the host cannot send (for example a spent body) gets the bare 500 instead of Bun's 50 KB HTML debug page (development) or "Something went wrong!" (production). Pinned by a child process test for NODE_ENV development and production. This enforces E4/E6; it is not a new contract.
2. **`development` left at its default**: probe on Bun 1.4.5 showed explicit `development: false` turns on port reuse, so a taken port binds twice and E7 breaks (the suite's "rejects a bad port" check caught it). Recorded in a code comment. **Worth adding to the design guide's Bun behaviors table** (Leader owns `docs/js-bun-idioms.md`).
3. **Idle timeout kept at Bun's default (10 s)** and documented in `src/http/README.md` Contracts: a request or stream silent for over 10 s gets ECONNRESET, in every NODE_ENV (probed). Disabling it (`idleTimeout: 0`) would remove a protection that belongs to scopes 007/030. Note: AC-5's "a request that never finishes holds stop() forever" is in practice bounded by this host default. **Follow up for scope 007 (timeouts) and 009 (SSE needs it raised).** Not posted as a DECISION_REQUEST because the spec contract is unchanged; the Leader may want to amend AC-5 wording.
4. **Suite internals**: `HTTP_ENGINE_CHECKS` (internal list, exported from the suite file, not from `ala-js/testing`), an `ensure()` helper that names the broken rule, a bounded final `stop()` in `withServer`, and bad port values 70000, -1, 1.5, NaN (spec names only 70000; extras are stricter, same rule E7).
5. **Outside view, AC-1 extra**: besides the spec's regex, it fails on any reference to the vendor module in `dist/http/**/*.d.ts` (`from "bun"`, `import("bun")`, `types="bun"`). **Spec wording note for the Leader:** AC-1 could mention this module check; spec content was read only for me.
6. **Not taken (review minor):** verifying no listener after a taken port rejects by re-serving the freed port, because it races with parallel test processes and would make the suite flaky. The reviewer accepted this.
7. The safety net's `content-type` is exactly `text/plain` (spec literal), no charset.

## Commands (final run on 39f417c, Bun 1.4.5, macOS arm64)

| Command | Result |
|---|---|
| `bun install --frozen-lockfile` | exit 0, no changes |
| `bun run gate` | exit 0: 36 files formatted, lint clean, "No boundary violations in 15 files.", "No type errors in 26 files", `bun test --parallel` 169 pass 0 fail across 10 files, build ok |
| `bun run outside-view` | exit 0: 3 dist/http declaration files clean, `bun index.ts` and the compiled executable printed `"1.4.5\n200"`, strict `bun check` passed |
| `bun test --parallel` ×5, `bun test --rerun-each 5 packages/ala-js` | all pass, no flakes |
| `NODE_ENV=production bun test packages/ala-js` | all pass |
| AC-1 probe: "Wraps Bun.serve" in the `bunEngine` doc comment | outside view exit 1 naming `dist/http/bun-engine.d.ts:2`; reverted |
| AC-10 probe: tier 1 `events` folder with `import type` of http | `bun run boundaries` exit 1, rule 24; removed |
| Self test negative probe: error handler removed | both NODE_ENV tests fail; restored |

Per AC evidence: `.agent-flow/verify-ledger.md` (all ten met).

## Stages

| Stage | Status | Notes |
|---|---|---|
| develop | ran through its skill | Build plan steps 1 to 8. Spec gate passed (spec settles every value source). Status line set to In Progress. |
| check verify | ran through its skill | Library mode: scratch scripts against the public API, curl on the wire, negative probes. Verdict PASS, ledger in `.agent-flow/verify-ledger.md`. No `verify.md` written (sub-session, scope files read only). |
| test | ran through its skill (adapted) | Change set already committed, so the target was the branch change set (32078da..HEAD). Suite run automatically under auto mode. Added `bun-engine.test.ts` and four self test cases. |
| check review | ran through its skill | Fresh Sonnet reviewer, Changes requested (1 major, 7 minor, 3 nits). Fixes re-reviewed by the same reviewer: Approve with nits. |
| document changelog | ran through its skill | Four Added bullets and one Changed bullet under `[Unreleased]`, merged into the existing Changed heading. |

Fix status after review: major (error page) **re-reviewed, resolved**; minors (hung stop, bare toThrow, AC-1 module check, pipe hang) **re-reviewed, resolved**; idle timeout **re-reviewed, accepted as documented**; taken port leak **re-reviewed, declined and accepted**; Linux CI **open**. Re-review nits (grace timer, child test timeout) fixed in 0e01b76, **not re-reviewed** (nits); the spec AC-1 wording nit is for the Leader.

## Helpers and reviewers

- Reviewer: Claude Sonnet 5.5 (`general-purpose` subagent, `model: sonnet`, source `contrast` per the review table for an Opus author), effort inherited default, context **fresh** (not forked), continued once for re-review 1. **Disclosure: Sonnet is weaker than the Opus author**, as the brief anticipated.
- No other helpers (no scout or researcher: the area was small and the Bun APIs were probed directly).

## For the Leader

- Scope 002: develop, verify, test, review, document all ran; tick the matching boxes and decide `done` / spec `Accepted`.
- AGENTS.md: the State section could mention `ala-js/http` and `ala-js/testing` as the first contracts and the fakes/suites file pattern.
- `docs/js-bun-idioms.md` Bun behaviors table: (a) `Bun.serve({ development: false })` turns on port reuse, so a taken port no longer throws; (b) the default `idleTimeout` of 10 s resets silent requests in every NODE_ENV; (c) without an `error` handler, a Response Bun cannot send gets Bun's own HTML page in development.
- Spec 0003: AC-1 could name the vendor module check; AC-5's "forever" is bounded by the 10 s host idle timeout until scope 007.

## Risks

- Linux not observed: the graceful stop and taken port checks were probed on macOS only; CI runs ubuntu. Watch the first CI run.
- The 10 s idle timeout limits long handlers and future SSE until scope 007/009.

## Next action

Leader: merge `refs/heads/claude/relaxed-curran-6574c2`, then run `scope` reconciliation and `sync`.
