# 001 - Coding Standards and Tooling

[Scope index](./index.md) · Phase: Foundation · spec [0002](../specs/0002-coding-standards-and-tooling/index.md) · code `bunfig.toml`, `.oxlintrc.json`, `scripts/boundaries/`, `.github/workflows/ci.yml`

Capture the conventions from the real scaffold, then install the checks that keep every later package honest: strict types, lint, format, and the dependency rules.

**Done when:** root `AGENTS.md` reflects the real workspace; lint, format, strict type checks, package boundary checks and `bun test` run locally and in CI. A forbidden adapter import fails the boundary check. The starter needs neither decorator metadata nor another test runner to pass. Type checks run through `bun check` and tests through `bun test` (with `--parallel` in CI), so only lint, format, and the boundary check may need a tool from outside Bun, and each one answers the [design guide](../js-bun-idioms.md) questions before it is added.

- [x] Capture conventions + tooling choices: `/audit`
- [x] Decide the tooling (spec): `/architect`
- [x] Install the tooling: `/develop tooling`
  - [x] Format, lint, and stricter TypeScript (AC-1, AC-2, AC-3, AC-9, AC-10)
  - [x] Boundary check with every automated rule (AC-4, AC-5, AC-6)
  - [x] Local gate, CI workflow, design guide row (AC-7, AC-8)
- [x] Verify it: `/check verify tooling`
- [x] Check it runs clean: `/test`
- [x] Review it (fresh model): `/check review tooling`
- [x] Document it: `/document tooling`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for `/audit` and the tooling build. The whole product is described in the [README](../../README.md).

**Dependency rules**

- Core must not depend on Elysia.
- Domain must not depend on HTTP.
- Application must not depend on database implementations.
- Infrastructure implements application/domain contracts.
- Modules communicate through explicit public contracts.
- No circular module dependencies.
- All external integrations must be replaceable.

**Non functional requirements: Maintainability** (the part this scope covers)

- Strict TypeScript.
- Explicit dependency boundaries.
- Package level tests.

Architecture documentation is in [040](./040-documentation.md). Semantic versioning and the backward compatibility policy are in [042](./042-release-policy-and-version-1.md).

**Engineering governance** (the part this scope covers)

- Every major architectural decision must have an Architecture Decision Record (ADR).
- Every new package must define:
  - Responsibility.
  - Public API.
  - Dependencies.
  - Contracts.
  - Testing requirements.
  - Compatibility policy.

**Technology named in the requirements**

- Language: TypeScript
- Package Manager: Bun
- Workspace: Bun Workspaces
- Testing: Bun Test

**Project success metrics** (the part this scope covers)

- Number of external dependencies.
- Number of architecture boundary violations.

**Milestones**

- M0 (Architecture and RFC): Architecture decision records, package conventions, dependency rules.
