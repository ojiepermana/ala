# COMPLETED · af-20261204-000 · scaffold-000

**Posted**: 2026-12-05T06:03:00+07:00
**Worktree**: `/Users/ojiepermana/Worktrees/bun/scaffold-000-cfe6e8` · **Branch**: `claude/scaffold-000-cfe6e8` · **Base**: `034a2d8` (main) · **Head**: `fac11e6`
Worktree clean. Nothing pushed. `.agent-flow/` excluded through `info/exclude` (git resolves it to the shared common dir `/Users/ojiepermana/Development/ojiepermana/bun/.git/info/exclude`, the only exclude file worktrees have) and not committed.

## Commits (on the branch, oldest first)
- `504a0f6` feat: scaffold the Ala workspace from spec 0001
- `627018a` test: cover the Bun version floor, root exports, and create-ala stub
- `5af3b0c` docs: add the scope 000 scaffold review (Sonnet, approve with nits)
- `4122613` test: guard the Bun floor against engines drift and check the create-ala bin
- `fac11e6` docs: add a CHANGELOG entry for the workspace scaffold

## Changed paths (all inside owned paths)
- Root: `package.json`, `bun.lock` (new), `tsconfig.base.json`, `tsconfig.json`, `LICENSE`, `.gitignore`, `test-preferences.json`, `CHANGELOG.md`
- `scripts/outside-view.ts`
- `packages/ala-js/`: `package.json`, `README.md`, `LICENSE`, `tsconfig.build.json`, `src/index.ts`, `src/index.test.ts`, `src/core/{index.ts,runtime.ts,runtime.test.ts,README.md}`
- `packages/create-ala/`: `package.json`, `README.md`, `LICENSE`, `src/index.ts` (mode 755), `src/index.test.ts`
- `docs/reviews/2026-12-04-claude-scaffold-000-cfe6e8.md`
- `docs/specs/0001-stack-and-architecture/index.md`: status line only, `Proposed` → `In Progress` (left there as instructed)

**Dependencies / lockfile**: new `bun.lock`. Dev dependencies only, from the catalog: `typescript@7.0.2`, `@types/bun@1.4.5` (6 packages installed). No runtime dependencies anywhere.

## Commands and results (clean clone of `fac11e6`, Bun 1.4.5)
| Command | Result |
|---|---|
| `bun install --frozen-lockfile` | exit 0, 6 packages |
| `bun run build` | exit 0, `ala-js` writes `dist/**/*.d.ts` + maps |
| `bun check` | exit 0, no type errors in 7 files |
| `bun test` | exit 0, 17 pass, 0 fail, 3 files |
| `bun run outside-view` | exit 0: `bun index.ts` printed 1.4.5, strict app `bun check` passed, compiled executable printed 1.4.5; temp folder removed |

Extra verify evidence: `bun pm pack --dry-run` ships `src`, `dist`, README, LICENSE and no test file for both packages; `create-ala` stub prints the notice and exits 1; Node 24 import fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`; deep import `ala-js/src/core/runtime.ts` is refused by Bun; root export keys are exactly `MIN_BUN_VERSION, assertSupportedRuntime`; negative run (forced throw in `assertSupportedRuntime`) makes `outside-view` exit 1 with the stack trace in its report.

## Stages
1. develop: **ran through its skill** (`/develop`, scaffold path, inline on Opus 5.5). Scope boxes not ticked (Leader owns `docs/scope/*`).
2. check verify: **ran through its skill** (`/check verify`, inline). Verdict PASS, every First scaffold row, Commands row, manifest rule, TypeScript baseline, version floor, README, and LICENSE item met with evidence. The spec has no `AC-N` IDs, so checks were derived from those sections. `verify.md` not written (not an owned path); evidence is above.
3. test: **ran through its skill** (`/test`, inline). Scope was the last commits (nothing uncommitted); `test-preferences.json` written with the Leader settled content; run after writing = yes. 17 pass.
4. check review: **ran through its skill** (`/check review`). Verdict **Approve with nits**: 0 blockers, 0 majors, 3 minors, 6 nits. Findings in `docs/reviews/2026-12-04-claude-scaffold-000-cfe6e8.md`.
   - Fixed: minor 1 (engines drift test), minor 2 (create-ala README), nit (executable bit test). These are minors, so no re-review was required; status **not re-reviewed**.
   - Accepted, not fixed: minor 3 (throw path of `assertSupportedRuntime` untested: `globalThis.Bun` and `Bun.version` are non configurable on 1.4.5, probed; the spec designed the reason function for exactly this). Nits left as is: stdout + `process.exit(1)` in the stub (spec says prints), tarball glob in outside-view, duplicate literal assertion.
5. document: **ran through its skill** (`/document changelog`, inline). New `CHANGELOG.md` (Keep a Changelog), one `Added` section for the scaffold.

## Helpers
- Reviewer: fresh non fork `general-purpose` subagent, model **Sonnet 5.5** (source: contrast, Opus author → Sonnet reviewer), effort inherited default, context fresh (given code paths and the spec, not my conclusions). **Limitation**: Sonnet is a weaker model than the Opus author; a different family review was not authorized.
- No other helpers (scout/researcher skipped: the change is small and the spec fully specifies the files).

## Decisions (auto mode, all routine, none changes the spec)
- `outside-view.ts` imports `MIN_BUN_VERSION` from the source for its expected value, uses Bun Shell with `process.execPath` so all steps run on the same Bun, and reports `ShellError` output.
- The outside app's `@types/bun` range is `^1.4.5`, matching the catalog.
- Test files: `src/index.test.ts` (root export surface) and `packages/create-ala/src/index.test.ts` (stub behavior) added beside source; `create-ala` test writes the floor literally because `create-ala` must not import `ala-js`.
- No DECISION_REQUEST was needed.

## Needed scope / context updates (Leader: `/scope`, `/sync`)
- Scope 000: tick `Scaffold from the decision`, `Verify it`, `Test it`, `Review it`, `Document it`; status per user. Spec 0001 stays `In Progress` until the user marks 000 done (then `Accepted`).
- `AGENTS.md`: replace "no package.json ... no build, lint, or test commands" with the real commands (`bun install`, `bun run build`, `bun check`, `bun test`, `bun run outside-view`); five top level groups (add `apps/`); note `test-preferences.json` (bun test, `*.test.ts` next to source).
- Scope 001 candidates: add `scripts/` to the root `tsconfig.json` include (outside-view is not type checked today; manually it is clean); decide whether a prerelease Bun (`Bun.semver.satisfies("1.5.0-canary.1", ">=1.4.5")` is false) should pass the floor, relevant if CI runs canary; consider a manifest rules test (three conditions, order, no wildcard).

## Risks
- Prerelease Bun versions would be rejected by the floor check (spec conformant; unconfirmed whether `Bun.version` ever carries a suffix).
- `outside-view` needs the npm registry or a warm Bun cache for `@types/bun`.
- `info/exclude` is shared by all worktrees of this repo, so `.agent-flow/` is now ignored in the Leader checkout too.

## Next action
Leader: review and merge `claude/scaffold-000-cfe6e8` into `main` locally, then run scope reconciliation and `/sync`.

## Leader integration (2026-12-05)
- Merged `claude/scaffold-000-cfe6e8` (fac11e6) into `main` with `--no-ff` as 167b23d.
- Rechecks on main, Bun 1.4.5: `bun install --frozen-lockfile`, `bun run build`, `bun check`, `bun test` (17 pass), `bun run outside-view` all exit 0.
- Review fixes: all minor/nit, accepted on rechecks (not re-reviewed). No blocker or major.
