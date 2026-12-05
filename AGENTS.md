# AGENTS.md

This file provides guidance to AI coding agents working in this repository.

## State of the repository

Ala is a planned application framework on Bun and TypeScript with a Laravel-style developer experience. The repository is early in the build: mostly planning documents plus the empty workspace scaffold. The key documents:

- `README.md`: the short product overview.
- `docs/scope/index.md`: the build plan, a status table of 44 numbered scopes (43 from the requirements, plus 043 added by a design review) plus the legend that defines how scope files work.
- `docs/scope/NNN-name.md`: one file per scope.

The workspace is scaffolded (scope 000, spec [0001](./docs/specs/0001-stack-and-architecture/index.md)): a private root `ala-workspace`, the main package `packages/ala-js` (TypeScript source plus `.d.ts`, subpath exports, zero runtime dependencies), and the `packages/create-ala` stub. Scope 001 (spec [0002](./docs/specs/0002-coding-standards-and-tooling/index.md)) added format, lint, the boundary check, and CI. Scope 002 (spec [0003](./docs/specs/0003-core-contracts/index.md)) added the first contracts: `ala-js/http` (`HttpApp`, `HttpEngine`, the native `bunEngine`) and `ala-js/testing` (the engine conformance suite), and fixed the wiring rule later scopes build.

## Commands

All run from the repository root on Bun 1.4.5 or newer, and all exit 0 on a clean clone:

- `bun install` (CI adds `--frozen-lockfile`)
- `bun run build` writes `dist/*.d.ts` for each package with a `build` script
- `bun check` type checks every workspace through the root `tsconfig.json`, no build needed
- `bun test` runs every `*.test.ts`; tests sit next to the source they cover (`test-preferences.json`)
- `bun run outside-view` packs `ala-js` and checks it from a throwaway app, the way a user sees it
- `bun fmt --check` checks formatting (TypeScript, JSON, YAML, TOML; Markdown and `docs/` are left alone)
- `bun run lint` runs oxlint (`bun lint` reaches the same script on 1.4.5)
- `bun run boundaries` checks the spec 0001 dependency rules; `scripts/` is linted, formatted, and type checked, but not boundary checked
- `bun run gate` runs format, lint, boundaries, `bun check`, `bun test --parallel`, and build in order; CI is `.github/workflows/ci.yml`

Do not add a `check` or `fmt` script to the root `package.json`: it would hide the built in `bun check` and `bun fmt`.

## How the plan is organized

The scope number is the build order. Each scope file has the same shape: an intent paragraph, a **Done when** line, a checklist of next steps, and a **Requirements** section copied from the product requirements (`BUN-PRD-001`, version 0.1.0). That Requirements section is the source of truth for what the scope must deliver. The original PRD file is no longer in the repository, and the README no longer carries the full detail, so do not treat the README as complete.

Scopes are driven by a skill workflow, described in the legend of `docs/scope/index.md`:

- `/scope` maintains the scope files, `/architect <scope>` writes a spec to `docs/specs/`, `/develop <scope>` builds it, then `/check verify`, `/test`, `/check review`, and `/document` follow. The project default tier is GA, which runs all of them. A tag beside a scope heading (for example `· Beta`) changes the rigor for that scope.
- A scope tagged `needs a decision` should go through `/architect` before `/develop`.
- The next step of a scope is its first unticked checkbox. The box whose label ends with `(spec)` is the decision box, and only `/architect` ticks it.
- Status moves `planned` → `in-progress` → `done`. The user decides when a scope is `done`.
- Build tasks belong in the spec's `## Build plan`. A scope file carries only the milestone rollup.

Numbering rules: three digits, heading `NNN - Name`, file `NNN-name.md`. A new scope takes the next free number, and a number is never reused. When a scope's status changes, update both its file and the table and phase counts in `docs/scope/index.md`.

The build approach is Tracer Bullet: scope 003 (Walking Skeleton) proves one thin real thread through the reference app. The [early checkpoints](./docs/scope/index.md#what-to-prove-first) borrow small pieces of later scopes without changing their completion order or status.

## Architecture constraints from the requirements

These are fixed by the requirements and apply to any code written here. They are listed in full in `docs/scope/000-stack-and-architecture.md`.

- Modular monolith first, with Domain, Application, Infrastructure, and Presentation boundaries inside each module.
- Core must not depend on Elysia. Elysia is one HTTP engine adapter, and the engine must stay replaceable.
- Domain must not depend on HTTP. Application must not depend on database implementations. Infrastructure implements application and domain contracts.
- Modules talk to each other only through explicit public contracts, with no circular dependencies and no access to another module's internal repositories.
- Every external integration (database, queue, cache, storage, mail) is an adapter behind a contract, and every adapter needs conformance tests against that contract.
- No mandatory ORM: native SQL, with an optional query builder.
- Major architectural decisions need an ADR, and breaking changes need migration documentation.

The workspace has five top-level groups: `packages/` (framework), `adapters/` (replaceable infrastructure), `integrations/` (Angular, openapi-ts, MCP), `templates/` (starter apps), and `apps/` (private apps such as the reference app). A group's folder appears when its first scope lands.

## Stack

Bun 1.4.5+ and TypeScript, one main package `ala-js` with `@ala-js/*` add ons only where an npm dependency is needed, `create-ala` as the initializer, `bun test`, MIT license. The full table lives in [spec 0001](./docs/specs/0001-stack-and-architecture/index.md#proposed-stack).

## Build approach

Tracer Bullet, as recorded in the [scope index](./docs/scope/index.md).

## Bun idioms

Ala implements Laravel concepts with native Bun and TypeScript idioms, so Bun idioms and progressive developer experience are standing concerns in every design and code decision.

- Use the [JavaScript and Bun design guide](./docs/js-bun-idioms.md) when writing a spec or reviewing a change. Check new abstractions, dependencies, and default runtime costs against the [employee quickstart](./docs/quickstart.md) or a concrete PRD requirement.
- Prefer what Bun provides natively (for example `Bun.serve`, `Bun.SQL` tagged templates, `Bun.file`, `Bun.s3`, `Bun.redis`, `Bun.password`, `Bun.cron`, `Bun.CSRF`, `bun --hot`, `bun test`, `bun check`, Bun Workspaces) over a Node.js API or an npm package that does the same job.
- Practice progressive disclosure: keep the default path flat and ceremony-free (plain functions, Standard Schema validators, subpath exports, SQLite/SQL defaults for queues, sessions, and cache), and let apps opt into controllers, container tokens, layered DDD folders, Kysely, Elysia, Redis, or NATS as complexity warrants.
- Ship deterministic test fakes alongside every infrastructure contract rather than deferring test ergonomics to the end. A fake belongs to an app instance, not a global static.
- Add an external dependency only when Bun has no native equivalent, and say why in the spec or ADR.
- [AdonisJS](https://adonisjs.com/) is the reference for how Laravel concepts have already been expressed in TypeScript. Consult it when writing a spec, within the limits in the design guide's [prior art section](./docs/js-bun-idioms.md#prior-art-adonisjs): borrow naming and concepts, not its decorators, reflection based container, or Active Record ORM.
- Do not port a Laravel, AdonisJS, or Node.js pattern as is (no reflection magic, decorators, ActiveRecord models, or mutable static facades). Express the concept the way Bun and TypeScript would.
- Bun moves fast. Check the current Bun documentation for the targeted version (1.4+) before relying on an API from memory. The design guide keeps a [table of Bun behaviors](./docs/js-bun-idioms.md#bun-behaviors-to-design-around) already checked (for example, SQLite transactions share one connection). Read it before database, queue, scheduler, session, or telemetry work, and update it when you check a newer version.

## Required skills

- Always use the `modern-web-guidance` skill in this repository. Invoke it before starting work on a task, and follow its guidance for any HTML, CSS, or client-side JavaScript.

## Agent skills

- Declined: Agent Skill and MCP search for Bun and TypeScript (spec 0001).

## Conventions

- Documentation is written in English. The repository owner usually writes requests in Indonesian.
- Commits have gone directly to `main` so far, and the remote is `origin`.
- Code is ES modules with named exports only. Every relative import ends in `.ts`, and a folder exposes its public surface through its own `index.ts`.
- Each responsibility folder in `packages/ala-js/src` and each published package has a `README.md` with the six package facts (Responsibility, Public API, Dependencies, Contracts, Testing requirements, Compatibility policy). A folder README opens with `Tier: N` and lists the folders it imports under Dependencies ([spec 0001 governance](./docs/specs/0001-stack-and-architecture/index.md#governance)).
- Format, lint, the boundary check, the extra TypeScript options, and CI are decided in [spec 0002](./docs/specs/0002-coding-standards-and-tooling/index.md).
- A contract lives in `src/<capability>/contracts.ts`; its fake is `fake<Name>()` in `src/testing/fakes/` and its suite is `<contract>Conformance(label, create)` in `src/testing/conformance/`, both exported from `ala-js/testing` ([spec 0003 file pattern](./docs/specs/0003-core-contracts/index.md#fakes-and-conformance-suites-the-file-pattern)).
- Wiring is plain arguments: a module's `setup` receives infrastructure such as the database handle and passes it to its services; no tokens, static facades, or ambient lookups ([spec 0003 rules W1 to W7](./docs/specs/0003-core-contracts/index.md#question-1-how-a-module-service-receives-infrastructure-the-wiring-rule)).
