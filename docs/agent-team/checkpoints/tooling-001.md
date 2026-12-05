# COMPLETED: tooling-001 (run af-20261205-001)

Session tooling-001, branch `claude/modest-haslett-345ea1`, worktree `/Users/ojiepermana/Worktrees/bun/modest-haslett-345ea1`. Base `9a33842`, which contains `0f7bd2d`. The tree is clean apart from the untracked `.agent-flow/`. Nothing was pushed.

Target: spec 0002 (`docs/specs/0002-coding-standards-and-tooling/index.md`), scope 001. The spec status is now `In Progress` and stays there.

## Commits (on 9a33842)

| Commit | What |
|---|---|
| 9032452 | build: bunfig `[fmt]`, oxlint 1.96.0 pin, `lint` / `boundaries` / `gate` scripts, `.oxlintrc.json`, `toSorted()` fixes, four tsconfig options, `scripts` in the include list, spec status set to In Progress |
| 7e467d2 | feat(scripts): the boundary check (scanner, workspace reader, 15 rules, CLI) plus its temp workspace tests |
| 6e33763 | ci: `.github/workflows/ci.yml`, the design guide Tooling row, the spec 0001 Format and lint row |
| 1996d1e | test(scripts): the /test stage additions |
| 6d3297a | docs(reviews): the review findings |
| 0169fab | fix(scripts): fixes for the review findings |
| 48ea42f | docs(changelog): the CHANGELOG entry |
| 01262b4 | fix(scripts): fix for the re-review finding (regex after `=>` or an operator) |
| f2ca387 | docs(reviews): re-reviews 1 and 2 |

## Changed paths

- New: `bunfig.toml`, `.oxlintrc.json`, `.github/workflows/ci.yml`, `scripts/check-boundaries.ts`, `scripts/check-boundaries.test.ts`, `scripts/boundaries/{scan,workspace,rules,check,fixture}.ts`, `scripts/boundaries/{scan,check,workspace}.test.ts`, `docs/reviews/2026-12-05-claude-tooling-001-modest-haslett.md`
- Changed: `package.json` (root), `bun.lock`, `tsconfig.base.json`, `tsconfig.json`, `packages/ala-js/package.json` and `packages/create-ala/package.json` (bun fmt expansion only), `packages/ala-js/src/index.test.ts` and `scripts/outside-view.ts` (`toSorted()`), `docs/js-bun-idioms.md` (Tooling row only), `docs/specs/0001-stack-and-architecture/index.md` (Format and lint row only), `docs/specs/0002-.../index.md` (status line only), `CHANGELOG.md`
- Every path is inside the owned set. Nothing outside it was written.

**Dependency and lockfile:** the root gains the dev dependency `oxlint: "catalog:"`, with the catalog entry `"oxlint": "1.96.0"` (exact). `bun.lock` gains oxlint plus its optional platform bindings, all at 1.96.0. Only the binding for the current platform installs. No package gains any dependency. The `ala-js` tarball lists the same 13 files before and after (`bun pm pack --dry-run` at 0f7bd2d and at HEAD).

## Decisions (auto, inside owned paths)

1. **CI actions:** `actions/checkout@v7` and `oven-sh/setup-bun@v2`, checked live (`gh api .../releases/latest`: v7.0.1 and v2.2.0).
2. **Scanner regex rule:** the slash rule follows the spec's list, plus operators (`+ - * % < > ~ ^`) and keywords (`typeof`, `in`, `of`, ...), so that `=> /re/` and `return /re/` scan correctly. Two refinements came out of review:
   - `!` starts a regex only as a prefix. After a value it is a non null assertion, so `size! / 2` divides.
   - `++` and `--` are single tokens, and a keyword after `.` counts as a property name.
   - **Spec wording note for the Leader:** the spec lists `!` without qualification. Consider amending it to "`!` as a prefix". This is not a cross spec decision, so no DECISION_REQUEST was posted.
3. **Fail closed** (review minor): the check exits 2 when the root lists no workspaces, or when there is no package at `packages/ala-js`. This applies the spec's "never a silent pass" to a case the spec did not name.
4. **Rule 3** reports tier 0 importers too, as the rule table reads, so a tier 0 → tier 1 import gives both rule 3 and rule 6.
5. **Read more inputs:**
   - Dot folders are scanned (`dot: true`).
   - A template literal with no substitution is read as a plain string, so ``import(`x`)`` is checked.
   - Escape sequences in specifiers are decoded.
6. **Output:** violations print to stdout and errors to stderr. The summary uses the singular for one: `file` / `files` as well as `violation` / `violations`.

## Commands (final run on f2ca387, Bun 1.4.5, macOS)

| Command | Result |
|---|---|
| `bun install --frozen-lockfile` | exit 0, no changes |
| `bun fmt --check` | exit 0, "All 28 files are formatted." |
| `bun run lint` | exit 0 |
| `bun run boundaries` | exit 0, "No boundary violations in 7 files." |
| `bun check` | exit 0, "No type errors in 18 files" |
| `bun test` | exit 0, 139 pass, 0 fail, 7 files |
| `bun test --parallel` | exit 0, 139 pass, 0 fail |
| `bun run build` | exit 0 |
| `bun run gate` | exit 0 |
| `bun run outside-view` | exit 0, "outside view passed" |
| AC-5 probe: `import { Elysia } from "elysia"` added to `packages/ala-js/src/core/runtime.ts` | exit 1, `packages/ala-js/src/core/runtime.ts:27 rule 2: imports "elysia". ...`, then reverted |

The verify probes for every AC are in `.agent-flow/verify-ledger.md`. They cover:

- each formatter file type failing
- `: any` and an `import type` only cycle failing lint
- `--deny-warnings` behavior
- the gate stopping at its first failure
- static parsing of the CI YAML
- tarball file list parity

## Stages

| Stage | Status | Notes |
|---|---|---|
| develop | ran through its skill | Spec Build plan steps 1 to 6. The scope checkboxes and the spec Build plan boxes are read only for this session and were **not ticked**. |
| check verify | ran through its skill | Every AC is met with cited evidence. AC-8 is met statically only: the runtime part is blocked because nothing was pushed. |
| test | ran through its skill (adapted) | The change set was already committed, so the target was the branch change set (9a33842..HEAD) rather than uncommitted files. The suite ran automatically under auto mode. |
| check review | ran through its skill | Fresh reviewer that did not fork from this session. Details below. |
| document changelog | ran through its skill | One entry under `[Unreleased]`, in the existing Keep a Changelog format: Added, plus Changed for the stricter tsconfig. |

## Reviewer

- **Source and model:** a `general-purpose` subagent with an explicit `model: sonnet` (Sonnet 5.5), not forked from this session. It read the skill's `review-agent-prompt.md` and `review-guide.md`. Effort was the agent default.
- **Author and disclosure:** the author is Opus 5.5. Sonnet is the contrast model from the review table, and it is weaker than the author.
- **First attempt:** died on a network error (ENOTFOUND) before writing anything. A fresh reviewer was started, and nothing from the partial run was used.

**Round 1: changes requested.**

- **Major, regex versus division** (postfix `!`, `++`/`--`, keywords used as property names): fixed in 0169fab. **Re-reviewed.**
- **Minors**, all fixed in 0169fab and **re-reviewed**:
  - rule 3 skipping tier 0 importers
  - a silent pass when there was nothing to check
  - dot folders not scanned
  - spreads and plain templates invisible to the scanner
  - test gaps
- **Nits fixed:** escape decoding, one shared comparator, `lineOfKey`.

**Re-review 1: changes requested.**

- **New major:** after dropping the operator punctuators, a regex after `=>` or an operator was read as division. Fixed in 01262b4. **Re-reviewed.**

**Re-review 2: approve with nits.** No blocker, no major, no minor open. Four nits remain, all accepted:

- A `/` at the start of a line is read as a regex. This follows the spec text.
- `if (x) /re/` is read as division. Rare.
- `import type X = require()` is reported with `typeOnly: false`. Harmless.
- AGENTS.md is stale. Left for /sync.

The findings file is `docs/reviews/2026-12-05-claude-tooling-001-modest-haslett.md`.

## For the Leader (do not edited here)

- **Scope 001:** tick the three milestone boxes under `Install the tooling`, plus `Verify it`, `Test it`, `Review it`, and `Document it`, if you agree. Status is your call.
- **Spec 0002:** tick the Build plan boxes. If you accept decision 2, amend the scanner bullet to say "`!` as a prefix". If you accept decisions 3 and 4, record them too.
- **AGENTS.md (/sync):**
  - "Lint and the boundary check arrive with scope 001" is now stale.
  - Add `bun fmt --check`, `bun run lint`, `bun run boundaries`, and `bun run gate` to Commands.
  - Note that `scripts/` is type checked, linted, and formatted, but not boundary checked.
- **CI:** nothing has run on GitHub yet. Check the first push.

## Risks

- The import scanner is a heuristic tokenizer. The rare forms listed under the nits can either raise a false exit 2 (the safe direction) or be misread.
- `latest` Bun in CI may change `bun check` or `bun test` behavior. Format and lint are on the floor only, by design.
- The oxlint pin means new useful rules arrive only when someone raises the version.

## Next action

The Leader merges `claude/modest-haslett-345ea1` into main locally, reruns `bun run gate`, and then runs `/sync` and the scope updates.
