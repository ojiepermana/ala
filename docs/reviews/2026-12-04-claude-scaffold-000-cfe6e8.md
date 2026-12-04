# Review, claude/scaffold-000-cfe6e8, 2026-12-04

**Reviewed by**: Sonnet 5.5 (author on Opus 5.5)
**Scope**: 24 files, branch vs main (merge base 034a2d8)
**Verdict**: Approve with nits

## Summary
The change is scope 000's scaffold: a private `ala-workspace` root, the `ala-js` package with the Bun version floor in `src/core/`, the `create-ala` stub, shared tsconfigs, and the `outside-view` script. It matches spec 0001 closely (manifests, tsconfig baseline, exports, README headings, `Tier: 1` first line, version-floor behavior and messages). I ran all five acceptance commands on Bun 1.4.5 and every one exits 0: `bun install --frozen-lockfile`, `bun run build`, `bun check` (7 files), `bun test` (14 pass), `bun run outside-view` (all three checks passed, temp folder removed, working tree clean afterwards). Packed tarballs contain no test files and the expected `dist`, `src`, `README.md`, `LICENSE`. No blockers or majors; the findings below are small drift risks and doc consistency.

## Minor
### 🟡 The floor version is repeated in several places with nothing keeping them in step, `packages/ala-js/src/core/runtime.ts:2`
**Problem**: `MIN_BUN_VERSION` is a literal in `runtime.ts`, repeated as `engines.bun` (`>=1.4.5`) in both `package.json` files, as the `@types/bun` catalog range in the root `package.json`, and as prose in READMEs. The tests assert the constant against the literal `"1.4.5"`, so they only confirm the constant equals itself.
**Why it matters**: The spec says the floor rises only through a spec update, and that update touches at least three files. If one is missed, `engines.bun` documents a different floor than the runtime check enforces, and no test notices.
**Suggested fix**: Add one small test that reads `packages/ala-js/package.json` and `packages/create-ala/package.json` and asserts `engines.bun === ">=" + MIN_BUN_VERSION`. It is cheap and covers the likeliest drift.

### 🟡 `create-ala` README says there are no tests, but the change adds two, `packages/create-ala/README.md:19`
**Problem**: "Testing requirements" reads "None for the stub. Scope 015 adds tests with the real initializer." `packages/create-ala/src/index.test.ts` already tests the notice, the exit code, and the shebang.
**Why it matters**: Governance says the README changes in the same commit as the facts it states. A reader of the README is told something false.
**Suggested fix**: Say the stub has a test for the notice, exit code 1, and the shebang, and that scope 015 extends it.

### 🟡 The throw path of `assertSupportedRuntime` is untested, `packages/ala-js/src/core/runtime.test.ts:40`
**Problem**: Only the no-throw case runs. The `if (reason !== undefined) throw new Error(reason)` branch, and the `globalThis.Bun?.version` wiring, have no test. The comment says Bun's global cannot be faked.
**Why it matters**: Low risk today (three lines, the reason function is tested), but it is the one branch that does the job users see, and scope 007 and 014 will call it first thing.
**Suggested fix**: Optional. If a cheap seam is wanted, run `assertSupportedRuntime` in a subprocess with a stubbed global, or accept the gap and keep the comment. Not blocking, because the spec fixes the signature as `() => void`.

## Nits
- ⚪ `packages/create-ala/src/index.ts:3`, `process.exit(1)` straight after `console.log` works on Bun, but `process.exitCode = 1` avoids any truncation risk on a piped stdout. Also an error exit usually prints to stderr; the spec says only "prints", and the test pins stdout, so this is the author's call.
- ⚪ `packages/create-ala/src/index.test.ts:18`, the shebang test checks the first line but not that the file is executable (`index.ts` is committed as mode 100755, which is right). A mode check would guard a lost bit.
- ⚪ `scripts/outside-view.ts`, the script is not in the root `tsconfig.json` include list (spec-conformant), so `bun check` never checks it. I checked it separately against the base config and it has no type errors. Worth adding to scope 001's list.
- ⚪ `scripts/outside-view.ts:75`, the glob, `.sort()`, `.at(-1)` for the tarball is more than needed: the folder is new and holds exactly one `ala-js-*.tgz`.
- ⚪ `packages/ala-js/src/core/runtime.ts:13`, `Bun.semver.satisfies` returns false for prerelease strings (`1.4.6-canary.1` gives false on 1.4.5), so such a runtime would be told it is too old. I did not confirm that `Bun.version` ever carries a prerelease suffix (here it is plain `1.4.5` with the revision separate), so this is only a note for scope 001's "latest stable" CI.
- ⚪ `packages/ala-js/src/index.test.ts:9`, repeats the `"1.4.5"` literal assertion already made in `runtime.test.ts`.

## Strengths
- Manifests, `exports` condition order, `files`, `prepack`, and tsconfig options match the spec text exactly, and the `bun pm pack` contents confirm tests are not published.
- `outside-view.ts` tests the real consumer path (packed tarball, `@types/bun` install, strict app tsconfig with no custom conditions, `bun index.ts`, and `bun build --compile`), cleans up in `finally`, collects failures instead of stopping at the first, and surfaces `ShellError` output.
- `unsupportedRuntimeReason` takes a required parameter so `undefined` is testable, exactly as the spec explains, and the test covers boundary versions on both sides (1.4.4, 1.4.5, 1.4.6, 1.5.0, 2.0.0, 0.8.1).
- The root export test pins the exact public key list, so an accidental extra export (such as the reason function) fails.
- READMEs carry the six headings and `Tier: 1` as the first line of the folder README; no npm dependency or enum, namespace, or decorator was introduced.

## Test coverage
`bun test` runs 14 tests across 3 files, next to source as `test-preferences.json` states. Covered: the floor constant, the reason function across accepted and rejected versions and the non-Bun case, the root export shape, the `create-ala` notice, exit code, and shebang. Not covered: the throw branch of `assertSupportedRuntime` (see Minor), and consistency between `MIN_BUN_VERSION` and `engines.bun`. The end-to-end package shape is covered by `bun run outside-view`, which passed.
