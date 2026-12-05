# Review, claude/modest-haslett-345ea1, 2026-12-05

**Reviewed by**: Sonnet 5.5 (author on Opus)
**Scope**: 24 files, branch vs main (merge base 9a33842)
**Verdict**: Changes requested

## Summary
The change adds `bun fmt` config, oxlint, four stricter TypeScript options, the zero dependency boundary check (scanner, workspace reader, 15 rules, command), the `gate` script, and the CI workflow. It is close to the spec: `bun run gate` exits 0 here, `bun test` and `bun test --parallel` both pass (115 tests), `bun install --frozen-lockfile` is clean, oxlint fails on a `: any` and on an `import type` only cycle, and the CI jobs match AC-8 (action tags checked against GitHub: `actions/checkout` v7.0.1 and `oven-sh/setup-bun` v2.2.0 exist). The headline issue is the regex versus division heuristic in the hand written scanner: it throws false scan errors (exit 2) on ordinary TypeScript such as `size! / 2` and `i++ / 2`, and can silently mis-tokenize a line. A few smaller fail-open holes and one rule 3 deviation from the spec table follow.

## Major
### 🟠 Regex versus division heuristic misreads valid division, `scripts/boundaries/scan.ts:24-47,108-114`
**Problem**: `regexAllowed()` decides from the previous token alone. Two punctuators in `REGEX_AFTER_PUNCT` are also postfix operators, so a slash after them is a division but is read as the start of a regex:
- `!` (non-null assertion, listed in the spec): `const h = size! / 2;` throws `unterminated regular expression literal`. With `noUncheckedIndexedAccess` on, `values[0]! / values[1]!` is realistic code.
- `+` and `-` (added beyond the spec's list): `const h = i++ / 2;` throws. `i-- / 2; // c` does not throw, it silently swallows `/ 2; /` as a regex. `a! / 2 + b! / 3` also silently swallows ` 2 + b! `.
- `REGEX_AFTER_NAME` does not check for a preceding `.`, so a property named `of`, `in`, `do`, `new`, `delete`, `case`, `await`, and so on is treated as a keyword: `this.of / 2` throws.
- A line that starts with an operator (`a\n  / b`) throws. That follows the spec ("the start of a line"), but formatters usually leave operators at line end, so this is low risk.
I ran these through `scanImports`; the first, second, third and fourth all behave as described. None is covered by `scan.test.ts` (its division test only uses `b / c / d` and `(f) / 2`).
**Why it matters**: The gate and CI go red (exit 2) on legitimate code, and the only remedy is to rewrite the expression to please the scanner. The silent variants are worse: a mis-tokenized line can hide a quote, brace, or backtick and desynchronize the rest of the file, which is the fail-open direction for a boundary check.
**Suggested fix**: Treat `!` as postfix (division follows) when the token before it is a name, `)`, `]`, or a string/number; tokenize `++` and `--` as one token and treat them as postfix when a value precedes them; do not apply `REGEX_AFTER_NAME` when the previous token is `.` or `?.`. Drop `+`, `-`, `*`, `%`, `<`, `>`, `~`, `^` from the list unless a test needs them. Add scanner tests for each case above, and update the spec's scanner rule if it keeps `!` as listed.

## Minor
### 🟡 Rule 3 is skipped for tier 0 importers, which the spec table does not say, `scripts/boundaries/rules.ts:167-168`
**Problem**: `if (... || fromTier === 0) continue;` skips rule 3 whenever the importing folder is tier 0. The spec table says rule 3 is skipped only when either folder has no valid `Tier:` line. A tier 0 folder importing a tier 1 folder breaks rule 3 (higher tier) and rule 6; the check reports only rule 6 (verified: `ids` tier 0 importing `core` tier 1 gives `r6` only). No test covers tier 0 to tier 1.
**Why it matters**: Output differs from the contract, and a test written to the spec table (rule 3 on a tier 0 to tier 1 import) fails. The deliberate dedupe is reasonable, but it is an undocumented deviation.
**Suggested fix**: Either report both rules as the table reads, or change the spec table and add a test that pins the chosen behavior.

### 🟡 The check passes silently when there is nothing to check, `scripts/boundaries/workspace.ts:189-228`, `scripts/boundaries/rules.ts:117,135`
**Problem**: A root `package.json` with no `workspaces` key (or patterns that match nothing) yields zero packages and exit 0 (`No boundary violations in 0 files.`). A missing or renamed `packages/ala-js` makes `alaJs` undefined, and rules 1, 2, 3 to 8, 23 all return `[]`. I confirmed both exit 0 on a temp workspace.
**Why it matters**: The spec stresses "never a silent pass". A renamed `ala-js` folder, a typo in the workspace globs, or a moved manifest turns the whole check green.
**Suggested fix**: Exit 2 when the root manifest has no workspace patterns, or when no package named `ala-js` at `packages/ala-js` is found (the repository root script knows ala-js must exist).

### 🟡 Source discovery misses dot folders and non `.ts` extensions, `scripts/boundaries/workspace.ts:165`
**Problem**: `new Bun.Glob("**/*.ts")` uses the default `dot: false`, so `packages/ala-js/src/core/.hidden/a.ts` and `.foo.ts` are never read (verified: an `import "elysia"` in a dot folder gives no violation). The spec says "every `.ts` file, at any depth". Files with `.mts`, `.cts`, `.tsx`, or `.js` extensions, which Bun also runs, are not scanned either (the spec only names `.ts`, so that part is a coverage note, not a deviation).
**Why it matters**: A forbidden import can hide in a place the check promises to read.
**Suggested fix**: Pass `dot: true` to the glob (the `dist` and `node_modules` filter already handles the noise). Consider an error or a note when an `.mts`, `.cts`, `.tsx`, or `.js` file exists under a checked package.

### 🟡 Two import forms are invisible to the scanner, `scripts/boundaries/scan.ts:299,281-286`
**Problem**: (a) `...require("elysia")` and `...import("x")` are skipped because the previous token is `.` (the first dot of the spread). (b) A static template literal such as ``import(`elysia`)`` is ignored, same as a computed argument. The spec says only a non plain string literal is ignored, so (b) matches it, but it is a cheap bypass.
**Why it matters**: Each is a fail-open path for rule 2 and the add on rules. (a) is rare, (b) is deliberate evasion only.
**Suggested fix**: For (a), skip only when the `.` is not part of `...`. For (b), accept a template token with no substitutions as a plain string (keep the text in the token).

### 🟡 Test gaps against AC-6 and the scanner rules, `scripts/boundaries/check.test.ts`, `scripts/boundaries/scan.test.ts`
**Problem**: Every rule has a failing and a passing case, which is good. Missing: rule 3 tier 0 to tier 1 (see above), rule 19 and rule 5 cycle site (file and line of the first edge), rule 2 for a `tests/` file, the scanner's postfix `!`, `++`, `--`, `.of`, and `x! / y` cases (see the Major finding), and the dot folder discovery case.
**Why it matters**: The two weakest areas (regex heuristic and discovery) have no regression tests.
**Suggested fix**: Add the cases listed with the fixes above.

## Nits
- ⚪ `scripts/boundaries/scan.ts:156-163`, escape sequences in a string are reduced to the escaped character, so `"elysia"` is scanned as `u0065lysia` and the rule 2 message names the wrong module. Rule 2 still fails, so it is cosmetic.
- ⚪ `scripts/boundaries/scan.ts:318-322`, `import type X = require("x")` reports `typeOnly: false` (the `require` branch wins). Harmless: type only imports count for every rule.
- ⚪ `scripts/boundaries/rules.ts:99` vs `scripts/boundaries/check.ts:17`, one sort uses `localeCompare`, the other uses code unit order. Locale dependent ordering can pick a different "first edge" for a cycle on another machine. Use one comparator.
- ⚪ `scripts/boundaries/rules.ts:45-47`, `lineOfKey` matches any line that contains `"key"`, including a value in `keywords` or `scripts`. It can point at the wrong line.
- ⚪ `AGENTS.md` (State of the repository and Commands), still says lint and the boundary check "arrive with scope 001" and does not list `bun run lint`, `bun run boundaries`, or `bun run gate`. This is for `/sync`, outside the diff.

## Strengths
- The rules are small pure functions over a plain workspace model; the scanner, reader, and rules are separated as the spec files table asks, and a new rule is one more entry in `RULES`.
- Fail closed behavior is real: malformed manifests, malformed `workspaces`, unreadable files, and an unterminated string, comment, template, or regex all exit 2 and name the file; tests cover the command exit codes 0, 1, and 2 end to end.
- Template literal parts are handled correctly to any depth (stack of brace and template frames, line numbers intact), and type only and `import("x").T` forms are found.
- The fixture based tests build real temp workspaces, so each rule is tested through the same path as the command; the tests pass under plain `bun test` and `--parallel`.
- Gate order, CI triggers, concurrency, permissions, floor versus latest split, frozen lockfile, and the oxlint pin all match AC-7, AC-8, and AC-9; the `ala-js` `files` field is unchanged, so the tarball gains no file.

## Test coverage
`scripts/boundaries/*.test.ts` and `scripts/check-boundaries.test.ts` add 115 tests in 7 files (all pass). Each of rules 1 to 8, 13, 15, 17, 19, 21, 22, 23 has a failing and a passing case plus several edge cases (fenced code in READMEs, exact heading matching, type only cycles, test file exemptions). Untested: the scanner's postfix operator and property keyword cases (which are wrong, see the Major finding), tier 0 to tier 1 double reporting, dot folder discovery, and the silent pass on an empty workspace.
