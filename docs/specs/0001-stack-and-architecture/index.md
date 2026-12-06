# 0001. Stack and architecture for the Ala workspace

**Date**: 2026-12-04
**Status**: Accepted

## Summary

Ala ships as one main npm package named `ala-js`. Every capability that needs no outside library sits behind a subpath (a named entry point inside the package) such as `ala-js/http`. Extra packages under the `@ala-js` scope exist only where an outside library is needed, and `create-ala` starts new apps. The packages publish TypeScript source plus type declaration files, because Bun runs TypeScript directly, so there is no JavaScript build. A new app therefore installs one package with nothing behind it, and the scaffold in scope 000 has an exact shape to create.

## Decision

**Chosen option**: Option 1: one main package that ships source plus declarations, with add on packages only where an npm dependency is needed.

Ala is a Bun workspace with five groups (`packages/`, `adapters/`, `integrations/`, `templates/`, and `apps/`). It publishes `ala-js`, the `@ala-js/*` add ons, and `create-ala` on one shared version, under the MIT license, with Bun 1.4.5 as the oldest supported runtime.

## Rationale

Reasoning, the options that lost, and the evidence from the probes: see [rationale.md](./rationale.md).

## Proposed stack

"Fixed" means the requirements already decided it. "Here" means this spec decides it. A scope number means this spec only names the landing place and that scope designs it.

| Layer | Choice | Reason | Decided |
|---|---|---|---|
| Runtime | Bun only, 1.4.5 or newer | The requirements say 1.4+. 1.4.5 is the stable release every probe ran on (basis: `BUN-PRD-001` product frame; probe log in rationale.md). | Fixed, floor here |
| Language | TypeScript, checked by `bun check` | `bun check` is built in and reports the same errors as `tsc` (basis: Bun docs, `bun check`). | Fixed |
| Declarations | `tsc --emitDeclarationOnly` from `typescript` 7 (a dev dependency) | Stable Bun 1.4.5 cannot write `.d.ts` files yet (basis: probe log). | Here |
| Workspace | Bun Workspaces with a catalog (one shared list of dev dependency versions) | Named by the requirements. Catalogs keep `typescript` and `@types/bun` on one version (basis: Bun docs, catalogs). | Fixed |
| Published shape | `ala-js` plus `@ala-js/*` add ons plus `create-ala` | One install for the default app. A separate package must earn its place with an npm dependency (basis: `docs/js-bun-idioms.md`, "Before adding weight"). | Here |
| Ship format | TypeScript source plus `.d.ts`, no JavaScript build, for every package that runs on the Bun server | Bun runs `.ts` from `node_modules` through the `bun` export condition (basis: Bun docs, module resolution). | Here |
| Architecture | Modular monolith first. Flat modules that can grow into four layers. | Fixed by the requirements and the design guide. | Fixed |
| HTTP engine | Native `Bun.serve` inside `ala-js`. Elysia as `@ala-js/elysia`. | Core must not depend on Elysia. | 009 |
| Dependency injection | The Ala container inside `ala-js`, with no decorators and no reflection | Wiring is a function (basis: `docs/js-bun-idioms.md`). | 004 |
| Validation | Standard Schema compatible, carried without a runtime dependency | Zero dependency rule below. | 012 |
| Database | `Bun.SQL` tagged templates for PostgreSQL, MySQL, and SQLite inside `ala-js`. Kysely as `@ala-js/kysely`. | Bun ships the three clients, so no driver package is needed. | 016 to 019 |
| Queue, cache, session | Memory and SQL drivers plus `Bun.redis` inside `ala-js`. NATS as `@ala-js/nats`. | An app runs without a broker first. | 022, 027, 028 |
| Storage | Local (`Bun.file`) and S3 (`Bun.s3`) inside `ala-js` | Both clients are native. | 029 |
| Mail | Log and fake drivers inside `ala-js`. SMTP as `@ala-js/smtp`. | Bun has no native SMTP client (basis: Bun docs index, no entry). | 032 |
| API and SDK | OpenAPI document inside `ala-js`. `@ala-js/openapi-ts` and `@ala-js/angular` as add ons. | The generators bring npm dependencies. Code that runs in a browser or in a Node.js tool gets its package format from scope 035. | 033, 035 |
| Observability | Events on `node:diagnostics_channel` inside `ala-js`. `@ala-js/opentelemetry` subscribes. | The OpenTelemetry packages are npm dependencies. | 036 |
| Testing | `bun test`. Fakes and conformance suites in `ala-js/testing`. | A contract ships with its fake. | 034 |
| CLI | The `ala` command is a bin of `ala-js`, with an `ala-js/cli` subpath | Production commands ship with the runtime. | Home here, commands in 014 |
| Format and lint | `bun fmt`, oxlint, and the `bun run boundaries` check, as decided in spec [0002](../0002-coding-standards-and-tooling/index.md). | `bun lint` is documented but not in stable 1.4.5 (basis: probe log). | 001, spec 0002 |
| Deployment | A single file executable through `bun build --compile` | Static imports only (basis: `docs/js-bun-idioms.md`). | 014, 039 |
| Release | One shared version, published with `bun publish` | The release tool is chosen in scope 042. | Version rule here, tool in 042 |
| License | MIT, `Copyright (c) 2026 Ala contributors` | Same license as Bun, Elysia, and Laravel. | Here |
| Decision records | The specs in `docs/specs/` are the ADRs | One record for each decision. | Here |

### Names

| Thing | Name | Notes |
|---|---|---|
| Product | Ala | Unchanged. |
| Main npm package | `ala-js` | Imports read `ala-js` and `ala-js/http`. |
| npm scope for add ons | `@ala-js` | For example `@ala-js/elysia`. |
| Initializer | `create-ala` | `bun create ala my-app` runs it. |
| CLI command | `ala` | A bin of `ala-js`. Inside a project you run `bun ala <command>`. |
| Root workspace package | `ala-workspace` | Private, never published. |

The npm names `ala` and `alajs`, and the scopes `@ala` and `@alajs`, belong to other people. Three rules follow:

1. Docs, templates, and error messages never say `bunx ala`, `bun x ala`, `npx ala`, or `bun add ala`. Each of those fetches a stranger's package.
2. A new app starts with `bun create ala <name>`. Inside an app, commands run as `bun ala <command>`.
3. Every import in docs and templates uses `ala-js` or `@ala-js/*`. The older `ala/http` style in the planning docs is retired.

### Workspace layout

```text
package.json             private root (ala-workspace): workspaces, catalog, scripts
bun.lock                 committed
tsconfig.base.json       shared compiler options
tsconfig.json            includes every workspace, read by bun check at the root
LICENSE                  MIT
scripts/
  outside-view.ts        the outside view check
packages/
  ala-js/                published as ala-js
    package.json
    README.md
    LICENSE
    tsconfig.build.json  writes dist/*.d.ts
    src/
      index.ts           the root export, an assembly point
      <capability>/      one responsibility folder each (index.ts, README.md)
    tests/               conformance runs and tests that span folders (created at first need)
    dist/                declarations only, ignored by git
  create-ala/            published as create-ala
adapters/<vendor>/       published as @ala-js/<vendor>, created by its owner scope
integrations/<tool>/     published as @ala-js/<tool>, created by its owner scope
templates/<name>/        starter sources, not workspace members
apps/reference/          private reference app, created in scope 003
docs/
```

Workspace globs: `packages/*`, `adapters/*`, `integrations/*`, `apps/*`. A glob whose folder does not exist yet is not an error.

What each group means:

| Group | Holds | Test for membership |
|---|---|---|
| `packages/` | Published packages with no npm runtime dependency | `ala-js` and `create-ala` only. |
| `adapters/` | A package that implements an Ala contract with a vendor library | It runs that contract's conformance suite. |
| `integrations/` | A package that uses Ala's public API to plug into an outside tool | It implements no Ala infrastructure contract. |
| `templates/` | Starter app sources that `create-ala` copies | Scope 041 owns the details. |
| `apps/` | Private apps that use Ala the way an outside app would | They import public subpaths only. |

**When does something get its own package?** Only when it needs an npm runtime dependency, or must be installable alone (`create-ala`). Everything else is a folder inside `ala-js`.

### Published packages

A package is created by its owner scope at first use. Scope 000 creates only the first two.

| Package | Folder | Why it is separate | Owner |
|---|---|---|---|
| `ala-js` | `packages/ala-js` | The main package. | 000 creates, every scope adds |
| `create-ala` | `packages/create-ala` | `bun create ala` needs this exact name. | 000 stub, 015 real |
| `@ala-js/elysia` | `adapters/elysia` | Needs `elysia`. | 009 |
| `@ala-js/nats` | `adapters/nats` | Needs a NATS client. | 027 |
| `@ala-js/smtp` | `adapters/smtp` | Needs an SMTP library, unless 032 writes a native client inside `ala-js`. | 032 |
| `@ala-js/kysely` | `integrations/kysely` | Needs `kysely`. | 018 |
| `@ala-js/opentelemetry` | `integrations/opentelemetry` | Needs the OpenTelemetry packages. | 036 |
| `@ala-js/openapi-ts` | `integrations/openapi-ts` | Needs `@hey-api/openapi-ts`. | 035 |
| `@ala-js/angular` | `integrations/angular` | Needs Angular. | 035 |
| `@ala-js/mcp` | `integrations/mcp` | Deferred. The name is reserved only. | Deferred |

The requirements also list `adapters/postgres`, `mysql`, `sqlite`, `redis`, and `s3`. These do not become packages. Bun ships native clients for all five, so each one is a driver file inside the capability that owns its contract. Each still sits behind that contract and still runs its conformance suite.

Not every add on runs on the Bun server. `@ala-js/angular` runs in a browser and is built by the Angular tools on Node.js. A package like that cannot ship TypeScript source behind a `bun` condition. Scope 035 sets the package format for anything that runs outside the Bun server, and such a package never imports `ala-js` at runtime.

### Responsibility map inside `ala-js`

This table reserves a landing place for each folder the requirements list. A folder is created by its owner scope when its first code lands, never ahead of need. An owner scope may merge or rename its rows before the first public release, and records the change by updating this spec.

Tiers: 0 is the base, 1 is the kernel, 2 is a capability, 3 is an edge.

| Requirements folder | Lands in | Public subpath | Tier | Owner |
|---|---|---|---|---|
| `core`, `foundation` | `src/core/` | `ala-js` (through the root export) | 1 | 002, 007, 008 |
| `container` | `src/container/` | `ala-js/container` | 1 | 004 |
| `contracts` | Not created ([spec 0003](../0003-core-contracts/index.md#tiers-and-folders-updates-spec-0001)). Each capability exports its own contract types from `src/<capability>/contracts.ts`. | None | None | 002 |
| `support` | `src/support/`, created by scope 005 for the Standard Schema types that `http` and `config` both need ([spec 0006](../0006-configuration/index.md#where-the-code-lands)) | None until an app needs one | 0 | 002, 005 |
| `config` | `src/config/` | `ala-js/config` | 1 | 005 |
| None (added by [spec 0006](../0006-configuration/index.md#where-the-code-lands)) | `src/signing/` | `ala-js/signing` | 1 | 005 |
| `logging` | `src/logging/` | `ala-js/logging` | 1 | 006 |
| `http` | `src/http/` | `ala-js/http` | 1 (the kernel boundary, [spec 0003](../0003-core-contracts/index.md#tiers-and-folders-updates-spec-0001)) | 002, 009 |
| `routing`, `middleware` | `src/routing/` | `ala-js/routing` | 2 | 010 |
| `controller`, `resources` | 011 decides (inside `src/http/` or its own folder) | 011 decides | 2 | 011 |
| `validation` | `src/validation/` | `ala-js/validation` | 2 | 012 |
| `database`, `migration` | `src/database/` | `ala-js/database` | 2 | 016, 017, 019 |
| `query-builder` | Native helpers in `src/database/`. Kysely in `@ala-js/kysely`. | `ala-js/database` | 2 | 018 |
| `auth`, `session` | `src/auth/`, `src/session/` | `ala-js/auth`, `ala-js/session` | 2 | 020 to 023 |
| `authorization` | `src/authorization/` | `ala-js/authorization` | 2 | 024, 025 |
| `events` | `src/events/` | `ala-js/events` | 2 | 026 |
| `queue` | `src/queue/` | `ala-js/queue` | 2 | 027 |
| `cache` | `src/cache/` | `ala-js/cache` | 2 | 028 |
| `storage` | `src/storage/` | `ala-js/storage` | 2 | 029 |
| `scheduler` | `src/scheduler/` | `ala-js/scheduler` | 2 | 031 |
| `mail`, `notifications` | `src/mail/`, `src/notifications/` | `ala-js/mail`, `ala-js/notifications` | 2 | 032 |
| `openapi` | `src/openapi/` | `ala-js/openapi` | 2 | 033 |
| `telemetry` | Each capability publishes its own diagnostics events. The subscriber is `@ala-js/opentelemetry`. | None | None | 036 |
| `cli` | `src/cli/` | `ala-js/cli`, bin `ala` | 3 | 014, 015 |
| `testing` | `src/testing/` | `ala-js/testing` | 3 | 034 |

Error handling (013) and HTTP protection (030) have no folder in the requirements list. Their owner scopes place them.

Scope 002 settled the provisional tiers in [spec 0003](../0003-core-contracts/index.md#tiers-and-folders-updates-spec-0001): `core` stays at tier 1, `http` moves to tier 1 because it holds the HTTP engine contract and the kernel that `core` builds on, and no `contracts` folder is created.

### Dependency rules

Scope 001 turns these into an automated boundary check. Until then they are review rules.

Rules for `ala-js`:

1. No runtime `dependencies`, no `peerDependencies`, and no `optionalDependencies`. Dev dependencies only.
2. No file in `ala-js` imports an npm package or an `@ala-js/*` package. The only imports are relative ones, `bun` and `bun:*` modules, and `node:*` modules.
3. A folder imports only from its own tier or a lower tier.
4. A folder imports another folder only through that folder's `index.ts`, at any tier, and only if its own README lists that folder under Dependencies.
5. No import cycles between folders.
6. Tier 0 folders import no other folder.
7. No folder imports `cli` or `testing`. If a capability declares a command, the command contract it uses lives in the kernel, and scope 014 places it.
8. `src/index.ts` is an assembly point. It may export again from tier 0 and tier 1 folders only, so `import "ala-js"` never loads a capability such as the queue or mail. No folder imports it.
9. A contract that a lower tier needs lives in that lower tier.
10. Every type that can be reached from a public signature is exported from a public subpath. Otherwise an add on cannot write its own declarations.
11. Importing a module has no side effect: it starts no server, opens no connection, reads no environment variable, and registers no global state.
12. Modules, commands, and migrations register through static imports. Nothing scans a directory at runtime.
13. Every relative import ends in `.ts`.
14. Rules 3 to 8 cover files that are not tests. A `*.test.ts` file, and any file under `tests/`, may also import the `testing` folder through its `index.ts`.

Rules for add on packages that run on the Bun server (`adapters/*`, `integrations/*`):

15. `ala-js` is a `peerDependency` written as `workspace:^`, plus a `devDependency` written as `workspace:*`.
16. The vendor library is a `peerDependency` when app code imports that library directly (Elysia, Kysely, `@opentelemetry/api`). Otherwise it is a regular `dependency` (a NATS client, an SMTP library).
17. An add on imports `ala-js` only through public subpaths, never by a relative path into `packages/ala-js`.
18. An adapter runs the conformance suite of the contract it implements, imported from `ala-js/testing`.
19. An add on imports another add on only if its README lists it, and never in a cycle.
20. A package that runs outside the Bun server (in a browser, or inside a Node.js tool) never imports `ala-js` at runtime. Rule 15 and the ship format do not apply to it. Scope 035 sets its format.

Rules for `apps/reference` and `templates/*`:

21. They import public subpaths only. They are the proof that the public API is enough.

How the dependency rules from the requirements map:

| Rule in the requirements | Enforced by |
|---|---|
| Core must not depend on Elysia | Rules 1 and 2. `elysia` may appear only in `adapters/elysia`. |
| All external integrations must be replaceable | Rules 15 to 18, plus a contract and a conformance suite for each one. |
| Domain must not depend on HTTP | Inside `ala-js`: rule 6 (tier 0 imports nothing), rule 3 (tier 1 never imports `routing`), and rule 24 (among tier 1 folders only `core` imports `http`, see spec 0003). Inside app modules: scope 008 and the boundary check in 001. |
| Application must not depend on database implementations | App modules receive a database handle as an argument. Scope 008 and 001 check layered modules. |
| Modules communicate through explicit public contracts, with no cycles | Rules 4 and 5 for folders. Scope 008 for app modules. |
| Explicit dependency injection, with no reflection | Rule 25 (spec 0005): `core` and `http` never import `container`, so the kernel stays usable without the container, which meets it only through the `ScopeOpener` contract in `http`. |

### Package manifest rules

The manifest for `packages/ala-js/package.json` on scaffold day:

```json
{
  "name": "ala-js",
  "version": "0.0.0",
  "description": "Ala: an application framework for Bun and TypeScript.",
  "license": "MIT",
  "repository": { "type": "git", "url": "git+https://github.com/ojiepermana/ala.git", "directory": "packages/ala-js" },
  "type": "module",
  "sideEffects": false,
  "engines": { "bun": ">=1.4.5" },
  "exports": {
    ".": {
      "@ala-js/source": "./src/index.ts",
      "types": "./dist/index.d.ts",
      "bun": "./src/index.ts"
    }
  },
  "files": ["src", "dist", "!src/**/*.test.ts"],
  "scripts": { "build": "tsc -p tsconfig.build.json", "prepack": "bun run build" },
  "devDependencies": { "typescript": "catalog:", "@types/bun": "catalog:" }
}
```

These rules cover every published package that has `exports` and runs on the Bun server, which means `ala-js` and the Bun add ons:

- **Each public subpath is listed by hand in `exports`.** No wildcard patterns. A path that is not listed is private, and Bun refuses to import it.
- **Every entry has exactly three conditions, in this order.** `@ala-js/source` points at the source and is used only inside this repository. `types` points at the declaration file. `bun` points at the source for the runtime.
- **No `default`, `import`, `require`, or `node` condition.** Ala runs on Bun only. On Node.js an import fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`. A `default` entry that throws a friendlier message was tested and dropped: Node.js fails earlier on any named import, with a worse message.
- **`prepack` runs the build.** `dist` is ignored by git, so this keeps a package from being packed or published without its declarations.
- **A subpath `./x` maps to `./src/x/index.ts` and `./dist/x/index.d.ts`.**
- **`files` ships `src` and `dist` without test files.** Each published package folder holds its own `README.md` and `LICENSE`.
- **`bin` entries point at a `.ts` file** that starts with `#!/usr/bin/env bun`. The `ala` bin arrives with scope 014.
- **Scoped packages add `"publishConfig": { "access": "public" }`**, because npm treats a scoped package as private by default.
- **`repository.url` is the `origin` git remote**, and `repository.directory` is the package folder.
- **`engines.bun` documents the floor.** Bun does not enforce it, so the runtime check below does.

Why the `@ala-js/source` condition exists: `tsconfig.base.json` turns it on, so `bun check` and editors inside the repository read the source and need no build first. Each `tsconfig.build.json` turns it off, so an add on builds against the `.d.ts` files of `ala-js`, exactly as an outside app sees them. Apps outside the repository never set this condition, so it does nothing for them.

The root `package.json`:

```json
{
  "name": "ala-workspace",
  "private": true,
  "type": "module",
  "workspaces": {
    "packages": ["packages/*", "adapters/*", "integrations/*", "apps/*"],
    "catalog": { "typescript": "^7.0.2", "@types/bun": "^1.4.5" }
  },
  "scripts": {
    "build": "bun run --filter '*' build",
    "outside-view": "bun scripts/outside-view.ts"
  },
  "devDependencies": { "typescript": "catalog:", "@types/bun": "catalog:" }
}
```

The root lists both dev dependencies itself. Bun's default linker for a workspace links a package only into the folder that declares it, and the root `bun check` needs `@types/bun` at the root. No `bunfig.toml` is needed yet.

`packages/create-ala/package.json`. It has no `exports`, no build, and no dependencies of any kind, so the rules above do not apply to it:

```json
{
  "name": "create-ala",
  "version": "0.0.0",
  "description": "Create a new Ala app.",
  "license": "MIT",
  "repository": { "type": "git", "url": "git+https://github.com/ojiepermana/ala.git", "directory": "packages/create-ala" },
  "type": "module",
  "engines": { "bun": ">=1.4.5" },
  "bin": { "create-ala": "./src/index.ts" },
  "files": ["src", "!src/**/*.test.ts"]
}
```

### TypeScript baseline

`tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "lib": ["ESNext"],
    "target": "ESNext",
    "module": "Preserve",
    "moduleDetection": "force",
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "noEmit": true,
    "strict": true,
    "skipLibCheck": true,
    "types": ["bun"],
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "erasableSyntaxOnly": true,
    "customConditions": ["@ala-js/source"]
  }
}
```

- This is the list the Bun docs recommend, minus `jsx` and `allowJs` (the framework has neither), plus the last two lines.
- `erasableSyntaxOnly` bans syntax that needs code generation: enums, namespaces, parameter properties, and decorators that emit code. This matches the rule that Ala uses no decorators.
- `isolatedDeclarations` stays off. Ala's API leans on inferred types, and that option would force a hand written type on every export.
- Scope 001 may add stricter options. It does not remove any of these.

Root `tsconfig.json` extends the base and includes `packages/*/src`, `packages/*/tests`, `adapters/*/src`, `adapters/*/tests`, `integrations/*/src`, `integrations/*/tests`, and `apps`. Do not write `apps/*`: that pattern matches only files that sit directly in `apps/`, so the reference app would never be checked.

Any other `tsconfig.json` in the workspace extends `tsconfig.base.json`, so editors keep the source condition.

`tsconfig.build.json` in each published package extends the base and sets `noEmit: false`, `declaration: true`, `emitDeclarationOnly: true`, `declarationMap: true`, `rootDir: "src"`, `outDir: "dist"`, and `customConditions: []`. It includes `src` and excludes `src/**/*.test.ts`.

### Commands

All five run from the repository root. "The empty workspace installs, builds, and passes one test" means all five exit with code 0 on a clean clone that has only Bun 1.4.5 installed.

| Command | What it does |
|---|---|
| `bun install` | Installs the workspace. CI adds `--frozen-lockfile`. |
| `bun run build` | Runs `bun run --filter '*' build`, which writes `dist/*.d.ts` for each package that has a `build` script, in dependency order. A package with no `build` script is skipped. |
| `bun check` | Type checks every workspace through the root `tsconfig.json`. No build is needed first. |
| `bun test` | Runs every `*.test.ts` in the workspace. |
| `bun run outside-view` | Runs the outside view check described under First scaffold. |

Do not add a `check` or `fmt` script to the root `package.json`. `bun check` and `bun fmt` run a script of the same name when one exists, which would hide the built in command.

### Bun version floor

`packages/ala-js/src/core/runtime.ts` holds three exports:

| Export | Shape | Behavior |
|---|---|---|
| `MIN_BUN_VERSION` | The string `"1.4.5"` | The floor. |
| `unsupportedRuntimeReason` | `(version: string \| undefined) => string \| undefined` | Returns `undefined` when `Bun.semver.satisfies(version, ">=1.4.5")` is true. For a missing version it returns `Ala runs on Bun 1.4.5 or newer. This runtime is not Bun.` For an older version it returns `Ala needs Bun 1.4.5 or newer. Found Bun <version>. Run "bun upgrade".` |
| `assertSupportedRuntime` | `() => void` | Calls `unsupportedRuntimeReason(globalThis.Bun?.version)` and throws an `Error` with the reason when there is one. |

- `src/core/index.ts` and the root export expose `MIN_BUN_VERSION` and `assertSupportedRuntime` only. The reason function stays internal.
- `src/core/runtime.test.ts` covers three cases through the reason function: `"1.4.5"` is accepted, `"1.4.4"` gives the second message, and `undefined` gives the first. A default parameter cannot do this job, because passing `undefined` triggers the default.
- On Node.js the import fails before any Ala code runs (see the manifest rules). The "not Bun" reason covers a host that resolves the `bun` condition without being Bun.
- App boot (scope 007) and the CLI entry (scope 014) call `assertSupportedRuntime()` before anything else.
- The floor rises only through an update to this spec. Scope 001 makes CI run on the floor and on the latest stable Bun.

### Versioning and compatibility

- `ala-js`, every `@ala-js/*` package, and `create-ala` carry the same version and release together.
- Every package is `0.0.0` until the first public release, which is `0.1.0`.
- The public API is the set of subpaths in `exports` plus the documented `ala` commands. Anything else may change without notice.
- Before 1.0, a breaking change raises the minor version and ships with a migration note. Scope 042 writes the policy for 1.0 and later.
- `bun publish` replaces `workspace:` and `catalog:` versions with real ones. It cannot produce provenance statements (signed proof of where a package was built) yet, so scope 042 decides how releases are signed.

### Governance

- **ADRs.** A spec in `docs/specs/` is the ADR for its decision. A major architectural decision gets a spec through `/architect` before code depends on it. There is no `docs/adr/` folder.
- **The six package facts.** Every published package, and every responsibility folder inside `ala-js`, has a `README.md` with these six headings: Responsibility, Public API, Dependencies, Contracts, Testing requirements, Compatibility policy. It is written when the first code lands, and it changes in the same commit as the code that changes a fact. The README of a responsibility folder opens with the line `Tier: N`, and lists each folder it imports as a bullet in backticks under Dependencies, so the boundary check in scope 001 can read both.
- **Conformance.** A contract arrives together with a deterministic fake (or a stated reason none is needed) and a conformance suite, both exported from `ala-js/testing`. Every driver inside `ala-js` and every adapter package runs that suite. The file pattern for fakes and suites is set in [spec 0003](../0003-core-contracts/index.md#fakes-and-conformance-suites-the-file-pattern).
- **Tests.** A `*.test.ts` file sits next to the source it covers. A `tests/` folder in a package holds conformance runs and tests that span folders. Tests are never published.
- **Tests that need a server.** A test that needs PostgreSQL, MySQL, Redis, S3, NATS, or SMTP runs only when its connection variable is set. Otherwise it skips with a visible notice. So `bun test` always passes on a clean clone with only Bun installed, and CI supplies the servers.
- **New weight.** A new package, dependency, or public abstraction answers the four questions under "Before adding weight" in `docs/js-bun-idioms.md`.
- **Breaking changes** need a migration note.

### First scaffold

What exists after `/develop Stack and Architecture`:

| Path | Content |
|---|---|
| Root | The root `package.json` shown above, `bun.lock`, `tsconfig.base.json`, `tsconfig.json`, `LICENSE`, `scripts/outside-view.ts`, and `.gitignore` entries for `node_modules`, `dist`, and `*.tgz`. |
| `packages/ala-js` | The manifest above, `README.md`, `LICENSE`, `tsconfig.build.json`, `src/index.ts` (exports from `./core/index.ts`), and `src/core/` with `index.ts`, `runtime.ts`, `runtime.test.ts`, and a `README.md` that opens with `Tier: 1`. |
| `packages/create-ala` | The manifest above, `README.md`, `LICENSE`, and a `src/index.ts` that starts with `#!/usr/bin/env bun`, prints `Ala is not released yet. Follow https://github.com/ojiepermana/ala for news.`, and exits with code 1. |

Not created yet: `adapters/`, `integrations/`, `templates/`, and `apps/`. Each appears when its first scope lands.

The scaffold is proven by the five commands under Commands. The last one, `bun run outside-view`, is the only check that sees the package the way a user does. `scripts/outside-view.ts` builds, packs `ala-js` with `bun pm pack` into a new folder in the system temp directory, and creates a throwaway app there that installs the tarball and `@types/bun`. The app's `index.ts` imports `MIN_BUN_VERSION` and `assertSupportedRuntime` from `ala-js`, calls the function, and prints the constant. The script exits with a code other than 0 unless all three of these hold:

- `bun index.ts` prints `1.4.5`.
- `bun check` passes with a strict app `tsconfig.json`: `moduleResolution: "bundler"`, `strict`, `types: ["bun"]`, `skipLibCheck: false`, `noUnusedLocals`, and `exactOptionalPropertyTypes`, and no `customConditions`.
- `bun build --compile` produces an executable that prints `1.4.5`.

The script removes its temp folder when it ends. It needs the npm registry, or a warm Bun cache, to install `@types/bun`.

## Consequences

**Positive**:
- The default API app installs one runtime package with zero transitive dependencies.
- There is no JavaScript build. Stack traces and go to definition land in real source.
- An app's type checker reads only `.d.ts` files, so a strict app `tsconfig.json` cannot fail on Ala internals.
- One version number answers every "do these work together" question.
- The load bearing mechanisms were run on Bun 1.4.5 before they were written down. The probe log is in rationale.md.

**Negative / tradeoffs**:
- The package name (`ala-js`) differs from the brand and the command (`ala`). `bunx ala` and `bun add ala` reach a stranger's package, so the docs must teach `bun create ala` and `bun ala`.
- Ala runs on Bun only. Node.js and other runtimes fail at import.
- The walls inside `ala-js` are held by a check, not by the package manager. Until scope 001 ships that check, only review stops a bad import.
- Everything releases together, so a fix in one add on releases every package.
- `typescript` stays as a dev dependency only to write `.d.ts`, so two type tools exist (`bun check` and `tsc`) and may rarely disagree.
- An app run from source makes Bun transpile Ala's TypeScript at each cold start. A compiled executable does not pay this.
- Inside the repository, checks read source, while outside apps read `.d.ts`. A problem that exists only in the declarations shows up only in the outside view check.
- An app that uses only HTTP still downloads the code for queue, mail, and the rest. That costs disk space, not startup time, because nothing unused is imported.
- The names `ala-js`, `@ala-js`, and `create-ala` are free today but not reserved until you publish them.

**Neutral**:
- The folder list in the requirements becomes a map of folders inside one package. Five adapter folders become driver files.
- Code style follows from the settings: `.ts` on every relative import, and no enums, namespaces, parameter properties, or decorators.
- The planning docs that show `ala/http` need the new name.

## Follow-up

- [ ] Reserve the names on npm (your step, since it needs your account): create the `ala-js` organization, which owns the `@ala-js` scope, then publish `ala-js@0.0.0` and `create-ala@0.0.0` once the scaffold exists. Turn on two factor sign in for publishing.
- [x] Update the two docs that showed `ala/...` imports: `docs/js-bun-idioms.md` (the "Cohesive packages" bullet) and `docs/scope/000-stack-and-architecture.md` (the Done when line). Done on 2026-12-04, so `/check verify` tests against `ala-js/...`.
- [ ] Update the docs that show a bare `ala <command>`: `README.md`, `docs/quickstart.md`, and scopes 010, 014, 015, 017, 018, 027, 031, 034, and 041. Inside a project the command is `bun ala <command>`. `ala new <name>` becomes `bun create ala <name>`, because scope 014 rules out a global install.
- [ ] `AGENTS.md` says the workspace has four top level groups. With `apps/` there are five. `/sync` or `/audit` owns that edit.
- [ ] Scope 001: `bun fmt` is native in Bun 1.4.5, so formatting needs no outside tool. `bun lint` is documented on bun.com but is missing from stable 1.4.5, so choose the lint tool with that in mind. Correct the Tooling row in `docs/js-bun-idioms.md`.
- [ ] Scope 001: automate the dependency rules as the boundary check (it reads the `Tier: N` line and the Dependencies list in each folder README), add `bun run outside-view` to CI, and run CI on Bun 1.4.5 and on the latest stable.
- [ ] Scope 001: decide `exactOptionalPropertyTypes` before scope 002 writes the first public API. Turning it on later means rewriting code.
- [x] Scope 002: confirm the tiers of `core`, `contracts`, and `http`, and set the file pattern for fakes and conformance suites. Done in spec 0003 on 2026-12-05.
- [ ] Scope 012: carry the Standard Schema interface without a runtime dependency (rule 1).
- [ ] Scope 032: decide whether SMTP is `@ala-js/smtp` on a maintained library or a native client inside `ala-js`.
- [ ] Scope 035: set the package format for `@ala-js/angular` and for any other package that runs outside the Bun server (rule 20).
- [ ] Scope 038: measure the cold start cost of running from source and set a budget.
- [ ] Scopes 015 and 041: decide how `create-ala` carries the templates, and whether a template is ever a workspace member. Keep template tests out of the root `bun test`. Every template lists `@types/bun` as a dev dependency, because Ala's declarations use Bun's types.
- [ ] Scope 042: choose the release tool and how releases are signed, because `bun publish` cannot write provenance statements yet.
- [ ] Revisit the declaration build when a stable Bun can write `.d.ts` files (`bun build --dts` or `bun build --library`). At that point the `typescript` dev dependency may go.
- [ ] `AGENTS.md` (through `/sync` or `/audit`): record the real commands after the scaffold, and record that the Agent Skill and MCP search for Bun and TypeScript was declined.
