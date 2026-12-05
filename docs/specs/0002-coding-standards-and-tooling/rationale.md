# 0002. Rationale: coding standards and tooling

[Back to the spec](./index.md)

## Context

Scope 000 left a working workspace: `bun install`, `bun run build`, `bun check`, `bun test`, and `bun run outside-view` all pass. What it did not leave is anything that stops a bad change. Spec 0001 wrote 21 dependency rules and said they are review rules until scope 001 automates them. The requirements ask for strict TypeScript, explicit dependency boundaries, package level tests, and a count of boundary violations as a success metric. A metric needs a tool that counts.

The forces are specific to this repository. Ala promises a light default install, so every tool must answer the four questions in the design guide before it is added. Bun 1.4.5 ships `bun check`, `bun test`, and `bun fmt`, but `bun lint` is documented on bun.com and still missing from the stable binary ("Script not found"). The boundary rules depend on Ala conventions that no general tool knows: a `Tier: N` line and a Dependencies list in each folder README. And `exactOptionalPropertyTypes` has to be settled before scope 002 writes the first public API, because turning it on later means rewriting code.

Without a decision, scope 002 starts writing contracts with no check on imports, the `any` type, or cycles, and the first violation becomes precedent.

## Options considered

The spec makes four separate calls. Each was weighed on its own.

### Format

**Option A: `bun fmt` (chosen).** Built in, Prettier compatible, configured in `bunfig.toml`. Pros: no dependency, already in 1.4.5. Cons: newer Bun versions may format slightly differently, so the format check is pinned to the floor job in CI.

**Option B: Biome.** Formatter and linter in one binary. Pros: one tool for both jobs. Cons: it duplicates a formatter Bun already ships, and its lint rules would still need the same boundary script.

**Option C: Prettier.** Pros: the reference formatter. Cons: an npm dependency for something `bun fmt` does natively.

On Markdown: formatting it was weighed and rejected. A probe on a copy of the repository showed `bun fmt` pads every table cell to the widest one (`docs/scope/index.md` alone changed 122 lines), so a one word status change would rewrite whole tables. The workflow skills edit docs line by line and rely on small diffs.

On width: at the default of 80, the TypeScript files would rewrap. At 100 only the three `package.json` files change.

### Lint

**Option A: oxlint (chosen).** A native binary from the Oxc project. Pros: one dev dependency (the package plus its platform binary, two packages in the install), fast, works with no config, has `import/no-cycle` and `typescript/no-explicit-any`, and reads an ESLint style config. Cons: not a Bun tool; type aware rules need a separate mode; a new version can add findings, so it is pinned.

**Option B: ESLint with typescript-eslint.** Pros: the most complete rule set, including type aware rules. Cons: a large dependency tree for a framework that counts dependencies, and slow on every run.

**Option C: Biome lint.** Pros: one binary, good TypeScript rules. Cons: brings a second formatter that must be turned off, and its import cycle rule is weaker for this layout.

**Option D: no linter, rely on TypeScript and the boundary check.** Pros: zero dependencies. Cons: scope 001 says lint runs locally and in CI, and `any` plus file level import cycles are not caught by `bun check`.

### Boundary check

**Option A: our own script (chosen).** About a few hundred lines in `scripts/boundaries/`, run with Bun. Pros: no dependency; reads the `Tier: N` line and README Dependencies list that spec 0001 defined for exactly this check; messages carry spec 0001 rule numbers. Cons: we own its tests and its bugs.

**Option B: dependency-cruiser.** Pros: mature, general, can express forbidden paths and cycles. Cons: an npm dependency tree; it cannot read the README tier and Dependencies convention without custom glue, so we would write most of the logic anyway and then also maintain its config.

**Option C: oxlint `import/no-restricted-paths` style rules.** Pros: no second tool. Cons: path patterns cannot express "only tier lower or equal" or "only if the README lists it", and every new folder would need a config edit.

### TypeScript strictness

**Option A: add four options now (chosen):** `exactOptionalPropertyTypes`, `noImplicitReturns`, `noUnusedLocals`, `noUnusedParameters`. Pros: settled before the first public API; the current code already passes. Cons: optional fields need more care in object spreads.

**Option B: add `noPropertyAccessFromIndexSignature` too.** Pros: makes index access visible. Cons: forces bracket syntax for every record read; `noUncheckedIndexedAccess` already makes the result type honest.

**Option C: keep spec 0001's list.** Pros: nothing to change. Cons: spec 0001 itself flagged `exactOptionalPropertyTypes` as a decision owed before scope 002.

## Rationale

Bun already owns three of the five jobs (type check, test, format), so the question was only what fills the gaps. For lint, the design guide's second and third questions decide it: the cost lands on contributors only (a dev dependency at the root, never in `ala-js`), and oxlint is the smallest install that catches `any` and import cycles. ESLint would answer the same need with a dependency tree that contradicts the project's own success metric. Pinning the version keeps CI deterministic, and the root `lint` script makes `bun lint` work today on 1.4.5.

The boundary check is the one place where writing code beats installing it. Spec 0001 designed the README conventions so a script could read them, and the rules (tiers, Dependencies lists, the assembly point) are Ala specific. A general tool would need nearly the same logic as glue. Keeping spec 0001's rule numbers in the messages ties every failure to its written reason. The scanner reads text instead of using `Bun.Transpiler` because the transpiler drops type only imports, and a type dependency across tiers is still a dependency.

`exactOptionalPropertyTypes` is decided now because spec 0001 asked for it before scope 002, and an outside app already checks fine with it (spec 0001 probe 11). CI splits format and lint onto the floor version so a formatting change in a newer Bun cannot fail CI by itself, while type checks and tests run on both versions because those are the behaviors the floor promises.

## Probes

Run on 2026-12-05 with Bun 1.4.5 on macOS, in a copy of the repository at commit `eed8382` in the session scratchpad.

| # | What | Result |
|---|---|---|
| 1 | `bun fmt --check` on the repository as is | 21 files need formatting, almost all Markdown. |
| 2 | `bun fmt` with default width, diff | 20 files, 479 insertions. Markdown tables padded to the widest cell. |
| 3 | `bunfig.toml` with `printWidth = 100` and `ignorePatterns = ["docs/", "*.md", ".claude/"]` | Only the three `package.json` files change. |
| 4 | `bun lint` | `error: Script not found "lint"`. |
| 5 | `bun add -d oxlint@1.96.0` | Two packages: `oxlint` and `@oxlint/binding-darwin-arm64`. |
| 6 | oxlint with the spec config on the repository | Two findings: `unicorn(no-array-sort)` in `packages/ala-js/src/index.test.ts` and `scripts/outside-view.ts`. |
| 7 | oxlint on two files that import each other, one with `: any` | `import(no-cycle)` on both, `typescript(no-explicit-any)`. Exit 1. |
| 8 | `Bun.Transpiler` `scanImports` and `scan` on a file with `import type`, `export type`, and `import("x").T` | All three type forms are missing from the result. |
| 9 | `require("typescript").preProcessFile` with TypeScript 7.0.2 | `undefined`. The TypeScript 7 package has no such helper. |
| 10 | The four new TypeScript options plus `scripts` in `include`, then `bun check` | No type errors in 8 files. |
| 11 | `bun test --parallel` | 17 pass, 0 fail. |

## References

**Project sources**:

- Spec [0001](../0001-stack-and-architecture/index.md): the dependency rules, the TypeScript baseline, the six package facts, the scope 001 follow ups.
- [`docs/js-bun-idioms.md`](../../js-bun-idioms.md): "Before adding weight" and the Tooling row of the Bun behaviors table.
- Scope [001](../../scope/001-coding-standards-and-tooling.md): the **Done when** line.
- The installed Bun 1.4.5 binary (`bun fmt --help --all`) and the Bun format docs page, checked for `printWidth` and `ignorePatterns`.

**Practices & standards**:

- One tool owns each finding (unused names belong to TypeScript, not the linter).
- Pin tools whose new versions can change a pass into a failure.
- Fail closed: a check that cannot read its input reports an error, never a pass.

## Cross check

On 2026-12-05 a fresh read only reviewer on another model (Sonnet 5.5; the author is Opus 5.5) read the draft against spec 0001 and the code. Under the run's `auto` decision policy every recommended fix was applied:

- Rules 2, 8, and 13 would have failed the clean clone: tests import `package.json` and `src/index.test.ts` imports the assembly point. Rule 13 now allows `.json`, rule 2 bounds relative paths by the package, rule 8 targets non test files in folders.
- Rule 7 now exempts test files, as spec 0001 rule 14 does. Test file, folder, README parsing, lexical resolution, cycle reporting, line numbers for non import rules, and the file count are now defined.
- Scanner edge cases (method calls named `import`, regular expression literals, nested template parts, unterminated input as exit 2) are now specified.
- oxlint `import/no-cycle` ignores `import type` cycles by default (confirmed by probe), so the config sets `ignoreTypes: false`.
- The local gate is `bun run gate`, because `bun ci` is a built in alias for `bun install`.
- CI does not cancel runs on `main`.

During the build (session tooling-001, accepted by the Leader under `auto`): `!` starts a regular expression only as a prefix, the check also exits 2 when the root lists no workspaces or `packages/ala-js` is missing, and rule 3 reports a tier 0 importer as well as rule 6. AC-1 names YAML and TOML, which `bun fmt` also formats.
