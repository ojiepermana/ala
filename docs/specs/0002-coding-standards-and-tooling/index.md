# 0002. Coding standards and tooling for the Ala workspace

**Date**: 2026-12-05
**Status**: Accepted

## Summary

This spec picks the checks that keep every later package honest, and says how each one runs. Formatting uses the formatter built into Bun (`bun fmt`). Lint uses oxlint, one small native binary installed as a dev dependency, because Bun 1.4.5 has no lint command yet. The dependency rules from spec 0001 become a boundary check, a small script of our own that needs no package at all. TypeScript gets four stricter options, and CI runs everything on the Bun floor (1.4.5) and on the latest stable Bun.

## Requirements

This spec is linked to scope [001](../../scope/001-coding-standards-and-tooling.md). Its **Done when** line is the source of these criteria.

**User stories**:

- As a contributor, I want one command that runs every check locally, so that I know before I push that CI will pass.
- As a reviewer, I want a forbidden import to fail a check, so that the walls in spec 0001 do not depend on me noticing it.
- As a maintainer, I want each tool to answer the four questions in the design guide, so that the workspace stays light.

**Acceptance criteria**:

- **AC-1**: `bun fmt --check` exits 0 on a clean clone, and exits 1 when a TypeScript, JSON, YAML, or TOML file is not formatted. Markdown files and everything under `docs/` are not checked.
- **AC-2**: `bun run lint` (and therefore `bun lint` on Bun 1.4.5) runs oxlint with the repository config and exits 0 on a clean clone. It exits 1 on any finding, warnings included. A `: any` annotation and an import cycle between two files each fail it, including a cycle made only of `import type`.
- **AC-3**: `bun check` type checks `packages`, `adapters`, `integrations`, `apps`, and `scripts` with the four new options from the TypeScript standard below, and exits 0 on a clean clone.
- **AC-4**: `bun run boundaries` exits 0 on a clean clone and prints how many files it read. It exits 1 and prints `file:line rule N: message` for each violation of an automated rule in the rule table below.
- **AC-5**: A file in `packages/ala-js/src` that imports `elysia` or `@ala-js/elysia` makes `bun run boundaries` exit 1 under rule 2. This is the forbidden adapter import named in scope 001.
- **AC-6**: Each automated rule has at least one test that builds a small workspace in a temp folder, breaks that rule, and expects that rule number in the result. Each rule also has a passing case. The tests run under plain `bun test` and under `bun test --parallel`.
- **AC-7**: `bun run gate` runs the local gate in this order and stops at the first failure: `bun fmt --check`, `bun run lint`, `bun run boundaries`, `bun check`, `bun test --parallel`, `bun run build`. It exits 0 on a clean clone.
- **AC-8**: `.github/workflows/ci.yml` runs on every push to `main` and on every pull request. One job runs format, lint, and boundaries on Bun 1.4.5. A matrix job runs install with `--frozen-lockfile`, `bun check`, `bun test --parallel`, `bun run build`, and `bun run outside-view` on Bun 1.4.5 and on the latest stable Bun.
- **AC-9**: No package gains a runtime dependency. The only new dev dependency is `oxlint` at the root, pinned to an exact version in the catalog. The `ala-js` tarball from `bun pm pack` lists no new file.
- **AC-10**: The starter needs neither decorator metadata nor another test runner: no tsconfig sets `experimentalDecorators` or `emitDecoratorMetadata`, and no test file imports from a runner other than `bun:test`. The boundary check enforces the second part (rule 22 below).

## Decision

**Chosen option**: format with `bun fmt`, lint with oxlint, check boundaries with our own zero dependency script, add four stricter TypeScript options, and run it all in GitHub Actions on two Bun versions.

Each tool is the lightest one that meets the scope: Bun covers formatting, type checks, and tests; oxlint fills the one gap Bun 1.4.5 leaves; and the boundary rules are specific enough to Ala that a short script beats a general tool.

**Implementation skills**: none.

## Standard definition

### Format

`bun fmt` with a `[fmt]` section in a new root `bunfig.toml`:

```toml
[fmt]
printWidth = 100
ignorePatterns = ["docs/", "*.md", ".claude/"]
```

- Every other option stays at the Bun default: two spaces, double quotes, semicolons, trailing commas everywhere, `lf` line endings, final newline.
- Width 100 matches how the scaffold is already written. A probe showed that only the three `package.json` files change on the first run (their one line objects expand).
- Markdown is left out. A probe showed `bun fmt` pads every table cell to the widest one, which turns a one word status change into a diff of the whole table. Docs are curated prose, and the workflow skills edit them line by line.
- Do not add a `fmt` script to the root `package.json` (spec 0001 already says so).

### Lint

oxlint, a dev dependency at the root only:

- Catalog entry `"oxlint": "1.96.0"`, exact, so a new oxlint release cannot add a finding to CI by itself. Raise it on purpose.
- Root script `"lint": "oxlint --deny-warnings"`. On Bun 1.4.5 `bun lint` runs this script. When a stable Bun ships a built in `bun lint`, this script hides it, and moving to the built in one is a follow up decision.
- Root `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["typescript", "import", "unicorn", "oxc"],
  "categories": { "correctness": "error", "suspicious": "error" },
  "rules": {
    "import/no-cycle": ["error", { "ignoreTypes": false }],
    "typescript/no-explicit-any": "error",
    "no-unused-vars": "off"
  },
  "ignorePatterns": ["dist/", "docs/"]
}
```

- `import/no-cycle` ignores type only imports by default, which the cross check confirmed. `ignoreTypes: false` makes them count, matching the boundary check.
- `no-unused-vars` is off because TypeScript reports unused names (see below). One tool owns each finding.
- The first run finds two `Array#sort()` calls (in `packages/ala-js/src/index.test.ts` and `scripts/outside-view.ts`). Change them to `toSorted()`. Do not turn the rule off.
- Type aware rules (such as floating promises) are not part of this spec. See Follow up.

### TypeScript

Add these four options to `tsconfig.base.json`. Every option from spec 0001 stays.

| Option | Why |
|---|---|
| `exactOptionalPropertyTypes: true` | Decided now, before scope 002 writes the first public API, because turning it on later means rewriting code. An optional field and a field set to `undefined` stay different, which is what JSON payloads and config objects mean. Spec 0001 probe 11 showed an outside app checks the `.d.ts` files fine with it on. |
| `noImplicitReturns: true` | Every code path of a function that returns a value says what it returns. |
| `noUnusedLocals: true` | Dead names fail the check. |
| `noUnusedParameters: true` | Same, for parameters. Prefix a name with `_` when a signature needs it. |

- `noPropertyAccessFromIndexSignature` stays off. It forces `env["PORT"]` over `env.PORT` and buys little next to `noUncheckedIndexedAccess`, which is already on.
- Add `"scripts"` to the `include` list of the root `tsconfig.json`, so the outside view script and the boundary check are type checked too.
- `experimentalDecorators` and `emitDecoratorMetadata` are never set (AC-10). `erasableSyntaxOnly` from spec 0001 already rejects decorators that emit code.

### Boundary check

A script of our own, `bun run boundaries`, with no dependency. It automates the dependency rules in [spec 0001](../0001-stack-and-architecture/index.md#dependency-rules) and keeps their numbers, so a message such as `rule 4` points straight at the rule text.

**Files**:

| Path | Holds |
|---|---|
| `scripts/check-boundaries.ts` | The command: runs the check from the repository root, prints the result, sets the exit code. |
| `scripts/boundaries/scan.ts` | `scanImports(source: string): ImportRef[]`, the import scanner. |
| `scripts/boundaries/workspace.ts` | Reads the workspace: package manifests, source files, folder READMEs. |
| `scripts/boundaries/rules.ts` | The rules, as functions over the workspace model. |
| `scripts/boundaries/check.ts` | `checkBoundaries(root: string): Promise<CheckResult>`, which ties the three together. |
| `scripts/boundaries/*.test.ts` | Tests next to the code they cover. |

Root script: `"boundaries": "bun scripts/check-boundaries.ts"`.

**Shapes**:

```ts
type ImportRef = { specifier: string; line: number; typeOnly: boolean };
type Violation = { rule: number; file: string; line: number; message: string };
type CheckResult = { filesRead: number; violations: Violation[] };
```

`file` is relative to the repository root and uses `/`. Violations are sorted by file, then line, then rule, so output is stable.

**The import scanner.** `Bun.Transpiler` drops `import type` lines and type positions, which a probe confirmed, so it cannot see a type dependency. The scanner reads the text itself:

- It skips `//` and `/* */` comments and the inside of string and template literals, and keeps line numbers.
- It finds the module specifier in `import ... from "x"`, `import "x"`, `export ... from "x"` (including `export *` and `export type`), `import("x")` (in code and in type positions such as `import("x").Cache`), and `require("x")`.
- It ignores `import(` and `require(` when the character before is `.` or part of a name (`x.import(`), so methods are not imports.
- A slash after `(`, `,`, `=`, `:`, `[`, `!` (as a prefix only; after a value it is a non null assertion), `&`, `|`, `?`, `{`, `}`, `;`, `return`, or the start of a line begins a regular expression literal, which it skips like a string. A template literal's `${ }` parts are scanned as code, nested to any depth.
- `line` is the line of the specifier string, which matters for imports that span lines.
- A string, comment, template, or regular expression still open at the end of the file is a scan error: the check stops with exit 2 and names the file. That is what "confused" means below.
- It marks `typeOnly` for `import type` and `export type` forms. Type only imports still count for every rule: a type dependency is a dependency.
- A dynamic `import()` whose argument is not a plain string literal is ignored. Rule 12 already forbids building module paths at runtime, and review catches it.

**What the check reads.** The workspace globs in the root `package.json` (`packages/*`, `adapters/*`, `integrations/*`, `apps/*`), plus `templates/*` when that folder exists. In each package it reads every `.ts` file, at any depth, and skips `dist/` and `node_modules/`. A glob match with no `package.json` is skipped. Files under `scripts/` are not checked. The root is the folder above `scripts/` (from `import.meta.dir`), unless a path is passed as the first argument, which the tests use.

**Test files.** A test file is any `*.test.ts` file, plus every `.ts` file under a package's `tests/` folder. Every other file, helpers and fixtures included, is not a test file.

**Folders inside `ala-js`.** A folder is a direct child directory of `packages/ala-js/src`. A file belongs to the folder named by its first path segment under `src`. A folder counts once it holds at least one `.ts` file. `src/index.ts` is the assembly point; the only other files allowed directly in `src` are test files (rule 8). Each folder's `README.md` must have the exact first line `Tier: N`, where N is 0, 1, 2, or 3. Its Dependencies list is read from the `## Dependencies` heading to the next `## ` heading, outside fenced code: each `-` or `*` bullet whose first code span is a folder name lists that folder. A line such as `None.` lists nothing. A listed folder that is never imported is fine.

**Resolving an import.** Relative specifiers are resolved lexically with `path.resolve` against the importing file, with no file system lookup. "Resolves to that folder's `index.ts`" means the result equals `packages/ala-js/src/<folder>/index.ts` exactly. An `ala-js` subpath maps to an `exports` key the usual way: `ala-js` is `.`, and `ala-js/x` is `./x`.

**Rules the check automates**:

| Rule | Applies to | Fails when |
|---|---|---|
| 1 | `packages/ala-js/package.json` | It has `dependencies`, `peerDependencies`, or `optionalDependencies` with any entry. |
| 2 | Files in `ala-js` | A specifier is not relative, `bun`, `bun:*`, or `node:*`. This covers npm and `@ala-js/*` names, bare Node names without `node:` (`fs`), `#` imports, absolute paths, and URLs. A relative specifier that resolves outside `packages/ala-js` also fails (a test may read `../../package.json`). |
| 3 | Non test files in `ala-js` folders | The imported folder has a higher tier than the importing folder. Skipped when either folder has no valid `Tier:` line, because rule 23 already reports that. |
| 4 | Non test files in `ala-js` folders, and the assembly point | An import into another folder does not resolve to that folder's `index.ts`, or (for a folder) its README does not list the target under Dependencies. A specifier that already fails rule 13 is reported under rule 13 only. |
| 5 | Non test files in `ala-js` | The folder graph (an edge per folder pair, type only imports included) has a cycle. Each distinct cycle is reported once, written from its alphabetically first folder, for example `events -> queue -> events`, at the file and line of its first edge. |
| 6 | Non test files in tier 0 folders | They import any other folder. |
| 7 | Non test files in `ala-js` folders other than `cli` and `testing` | They import the `cli` or `testing` folder. Imports inside `cli` or inside `testing` of their own folder are fine. Test files are exempt, as spec 0001 rule 14 says. |
| 8 | `ala-js` | The assembly point imports a folder above tier 1, a non test file inside a folder imports `src/index.ts`, or a file other than `index.ts` and test files sits directly in `src`. |
| 13 | Every checked package | A relative specifier ends in neither `.ts` nor `.json`. |
| 15 | `adapters/*`, `integrations/*` manifests | `ala-js` is not a `peerDependency` written `workspace:^`, or not a `devDependency` written `workspace:*`. Rules 15 and 17 are skipped for a package whose README has the exact line `Runs outside the Bun server.` (rule 20). |
| 17 | `adapters/*`, `integrations/*` | A relative specifier resolves into another workspace package (including `packages/ala-js`), or an `ala-js` subpath is not a key of the `ala-js` `exports` map. |
| 19 | `adapters/*`, `integrations/*` | An `@ala-js/*` import is not listed in the package README under Dependencies (same bullet format, the code span holds the package name), or the add on packages import each other in a cycle. |
| 21 | `apps/*`, `templates/*` | A relative specifier resolves into another workspace package, or an `ala-js` subpath is not a key of the `ala-js` `exports` map. |
| 22 | Test files in every checked package | They import a test runner other than `bun:test` (`vitest`, `jest`, `@jest/globals`, `mocha`). This is AC-10. |
| 23 | Each `ala-js` folder, and each published package | The README is missing, a folder README does not have the exact first line `Tier: N`, or one of the six headings is missing. A heading matches only as an exact level two line: `## Responsibility`, `## Public API`, `## Dependencies`, `## Contracts`, `## Testing requirements`, `## Compatibility policy`. A package is published when its manifest has no `"private": true` (today `ala-js` and `create-ala`). |
| 24 | Non test files in tier 1 `ala-js` folders | A tier 1 folder other than `core` imports `http`. Added by [spec 0003](../0003-core-contracts/index.md#tiers-and-folders-updates-spec-0001), which moved `http` to tier 1. |
| 25 | Non test files in `core` and `http` | They import the `container` folder. Added by [spec 0005](../0005-container/index.md#the-kernel-seam-ala-jshttp): the container meets the kernel only through the `ScopeOpener` contract in `http`. |

Rules 22 and 23 are new numbers. They automate spec 0001's governance bullets (the six package facts) and the scope 001 criterion on test runners. Rules 9, 10, 11, 12, 16, 18, and 20 stay review rules: they need meaning a text scan cannot see. Rule 10 is partly covered by `bun run outside-view`, which type checks an outside app against the `.d.ts` files.

Module layer rules inside apps (Domain must not depend on HTTP, Application must not depend on database implementations) wait for scope 008, which decides the module layout. The check is built so a new rule is one more function in `rules.ts`.

**Output**:

```text
packages/ala-js/src/core/runtime.ts:3 rule 2: imports "elysia". ala-js may import only relative paths, bun, bun:*, and node:* modules.
1 boundary violation in 7 files.
```

N counts the `.ts` files scanned, not manifests or READMEs. The summary says `violation` for one and `violations` otherwise. A violation not tied to an import uses line 1 of the manifest or README, or the line of the offending key or heading when there is one. With no violation it prints `No boundary violations in N files.` and exits 0. An unreadable file or a malformed manifest is an error: exit 2 with the reason, never a silent pass.

### Local gate

Root script named `gate`, because `bun ci` is a built in alias for `bun install` and a `ci` script would be confusing. In this order so the cheapest check fails first:

```json
"gate": "bun fmt --check && bun run lint && bun run boundaries && bun check && bun test --parallel && bun run build"
```

`bun run outside-view` stays out of the local gate because it needs the npm registry or a warm cache. CI runs it.

### CI

`.github/workflows/ci.yml`, GitHub Actions on `ubuntu-latest`:

- Triggers: `push` to `main`, and `pull_request`.
- `permissions: contents: read`, and a `concurrency` group per ref that cancels a run in progress except on `main` (`cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}`).
- Bun comes from `oven-sh/setup-bun` with an explicit `bun-version`. Check the current major tag of each action at build time.
- Job `static` (Bun 1.4.5): `bun install --frozen-lockfile`, `bun fmt --check`, `bun run lint`, `bun run boundaries`. Format and lint run on the floor only, because a newer Bun may format differently and that must not turn CI red on its own.
- Job `test`, matrix `bun-version: ["1.4.5", "latest"]`, `fail-fast: false`: `bun install --frozen-lockfile`, `bun check`, `bun test --parallel`, `bun run build`, `bun run outside-view`.

**Rollout**: one change for all of it. The existing code needs two `toSorted()` edits and the formatting of three manifests, and it already passes the stricter TypeScript options (probe in rationale.md).

**Exceptions**: none for checked code. `docs/` and Markdown are outside the formatter on purpose. Files under `scripts/` are linted, formatted, and type checked, but not boundary checked.

## Build plan

The order follows Tracer Bullet: a thin real check end to end first (the forbidden adapter import fails), then the remaining rules.

1. Add `bunfig.toml`, run `bun fmt` once, and add the catalog entry, root dev dependency (regenerate `bun.lock`), `lint` script, and `.oxlintrc.json`; fix the two `sort()` calls. Satisfies **AC-1**, **AC-2**, **AC-9**.
2. Add the four TypeScript options and `scripts` to the root `include`. Satisfies **AC-3**, **AC-10**.
3. Build the scanner, workspace reader, and rule 2 first, wired through `bun run boundaries`, with the elysia test. Satisfies **AC-4**, **AC-5**.
4. Add the remaining rules from the table, each with a failing and a passing temp workspace test. Satisfies **AC-4**, **AC-6**, **AC-10**.
5. Add the `gate` script and `.github/workflows/ci.yml`. Satisfies **AC-7**, **AC-8**.
6. Update the Tooling row in `docs/js-bun-idioms.md` (format is `bun fmt`, lint is oxlint until a stable `bun lint`, the boundary check is `bun run boundaries`), and the Format and lint row in spec 0001 to point here. Satisfies **AC-9** (the weight answer is recorded).

## Consequences

**Positive**:

- A forbidden import, an `any`, an import cycle, and a missing README fact now fail a check instead of waiting for review.
- The framework packages gain no dependency. The whole new weight is one dev dependency of two files (oxlint and its platform binary).
- CI proves the floor (1.4.5) and the latest stable Bun on every change.

**Negative / tradeoffs**:

- The boundary check is code we own and test. A rule spec 0001 adds later needs a function here too.
- The import scanner is a text scanner, not a parser. Odd syntax can confuse it, which is why it has its own tests and why an error stops the check rather than passing it.
- `exactOptionalPropertyTypes` makes some object spreads and option bags need `| undefined` written out.
- oxlint is pinned, so new useful rules arrive only when someone raises the version.
- CI cannot be seen running until the commits are pushed.

**Neutral**:

- `bun lint` runs the oxlint script on Bun 1.4.5. A future built in `bun lint` will be hidden by that script until someone decides to switch.
- Markdown formatting stays manual.

## Follow-up

- [ ] When a stable Bun ships `bun lint`, decide whether it replaces oxlint (compare rules for `import/no-cycle` and `no-explicit-any`).
- [ ] Consider type aware lint rules (floating promises, misused promises) once scope 002 adds async contracts. oxlint offers them through a separate type aware mode.
- [ ] Scope 008: add the app module layer rules to `scripts/boundaries/rules.ts`.
- [ ] Spec 0001 noted that a prerelease Bun (`1.5.0-canary.1`) fails the floor check. CI uses stable versions only, so nothing changes now. Revisit if CI ever adds canary.

## Rationale

See [rationale.md](./rationale.md).
