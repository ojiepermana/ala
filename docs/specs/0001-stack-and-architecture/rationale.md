# 0001. Stack and architecture: rationale

This file is the decision record for [index.md](./index.md). It holds the reasoning, the options that lost, and the evidence. A build does not need it.

## Context

The repository holds planning documents only. Scope 000 has to settle the workspace shape before any code exists, because all 43 later scopes build on it.

The requirements (`BUN-PRD-001`) fix a good deal: Bun 1.4+, TypeScript, Bun Workspaces, Bun Test, a modular monolith, a core that must not depend on Elysia, and every external integration behind a replaceable contract. They also list about 30 framework folders, 8 adapter folders, 3 integrations, and 3 templates, without saying which of those are npm packages.

Four forces shape the answer:

- **The first fifteen minutes.** The quickstart asks that a JavaScript developer new to Ala builds a persistent, tested endpoint in fifteen minutes, with no Docker and no broker. Every package a new app must install, and every version it must match, eats into that time.
- **Who pays for weight.** The design guide asks that an app which does not select a feature neither installs its dependencies nor imports it at boot. It also says the folder list is a map of responsibilities, not an order to publish forty packages.
- **Bun as the only runtime.** Bun runs TypeScript directly, ships native clients for SQL, Redis, and S3, and can compile an app into a single file executable. Bun also moves fast, and its documentation site describes commands that the stable release does not have yet, so each mechanism must be proven on a real version.
- **A small team.** One owner maintains the project today. Release work, version matching, and build tooling all compete with building the framework.

The planning docs also assumed two npm names: a package behind `ala/...` imports, and a `create-*` initializer. Nobody had checked whether those names were free.

Without this decision, each scope would invent its own package shape, the docs would keep teaching imports that cannot be installed, and the boundary check in scope 001 would have no rules to enforce.

## Options considered

### Option 1: one main package that ships source plus declarations

One published package, `ala-js`, holds every capability that needs no npm dependency, each behind a subpath export. Add on packages exist only where an outside library is needed. Packages publish TypeScript source for the runtime and `.d.ts` files for type checkers.

**Pros**:
- A new app installs one package with zero transitive dependencies.
- No JavaScript build, no bundler, and no risk of one module being bundled twice across subpaths.
- One version to release and to match.
- Unused capabilities cost nothing at startup, because nothing imports them.

**Cons**:
- The walls between capabilities are a lint style check, not a package boundary.
- Every app downloads every capability.
- It works on Bun only, and it leans on the `bun` export condition.
- The published shape departs from the folder list in the requirements.

### Option 2: a kernel plus feature packages, compiled to JavaScript

A small kernel package (app, config, HTTP, routing, validation, testing) plus about six feature packages (database, auth, queue, cache, storage, mail), each compiled to JavaScript with declarations, plus vendor adapters.

**Pros**:
- An app installs only the features it uses.
- Package boundaries enforce some walls for free.
- The compiled shape is what npm users expect, and it could run on another runtime later.

**Cons**:
- The quickstart app already needs three or four packages (kernel, database, testing) on matching versions.
- Each package needs a build, and shared code must be kept from being bundled twice.
- The features carry no npm dependencies, so the split isolates nothing.
- More packages to release for one maintainer.

### Option 3: one package for each folder in the requirements

About 38 published packages, the folder list read literally, each with its own manifest and private workspace walls.

**Pros**:
- The strongest walls: a missing dependency fails at install.
- It matches the requirements document one to one.
- Each package can be versioned and replaced alone.

**Cons**:
- A default app installs a dozen packages or more before its first route.
- Dozens of manifests, builds, and releases to keep in step.
- It contradicts the design guide and the scope index, which both reject mandatory tiny packages.
- Circular needs between small packages (routing and HTTP, auth and session) force awkward extra packages.

### Option 4: one package for everything, vendor libraries as optional peers

A single package also holds the Elysia, NATS, Kysely, and OpenTelemetry code. Their libraries are optional peer dependencies that an app installs only when it turns the feature on.

**Pros**:
- Exactly one package to install, release, and document.
- No add on versions to match.

**Cons**:
- Vendor types leak into the main package's declarations, so an app's type check can fail on a library it never installed.
- The rule that core must not depend on Elysia becomes a convention inside one package, with nothing to enforce it.
- Optional peers hide what an app really depends on.
- A broken vendor release can block a release of the whole framework.

## Rationale

Option 1 wins on the first two forces. The quickstart needs a database, HTTP, validation, and a test harness in its first fifteen minutes. Under option 1 that is one install. Under options 2 and 3 it is several installs whose versions must agree, for no gain: Bun's native clients mean the database, cache, queue, and storage drivers bring no npm dependency, so splitting them isolates nothing. The design guide's question "who pays for it" is answered by imports, not by packages. A capability that is never imported costs nothing at startup, and a library that only one adapter needs stays in that adapter's package. That is also why option 4 loses: the moment a vendor library is involved, a separate package is the only wall that the package manager and the type checker both respect.

Shipping source follows from Bun being the only runtime. Compiled JavaScript would exist only for runtimes Ala does not support, and it would bring a bundler and the classic hazard of one module being bundled into two subpaths. Shipping declarations beside the source keeps an app's type checker out of Ala's internals, which a source only package cannot promise. For a single maintainer, one version and a build step that only writes declarations is the lowest release burden on the table.

The cost of option 1 is real: walls by check, not by package. That cost is acceptable because scope 001 exists to build exactly that check, and this spec gives it numbered rules to enforce.

## Decisions in detail

"You" means you chose it in the design conversation. "Recommended" means I made the call, and you can overrule it.

| # | Decision | Pick | Why | Runner up | By |
|---|---|---|---|---|---|
| 1 | npm identity | `ala-js`, `@ala-js`, `create-ala` | `ala` and the `@ala` scope belong to others. This follows the common pattern of a short main package plus a scope for add ons. | `@ala/core`, if the scope had been yours | You |
| 2 | Published shape | One main package | See Rationale. | Kernel plus feature packages | You |
| 3 | Source layout | Folders in one workspace package | No bundling between internal pieces. | A private package for each folder | You |
| 4 | Native drivers | Inside `ala-js` | Bun ships the clients, so there is no dependency to isolate. | Thin vendor packages | You |
| 5 | CLI home | A bin of `ala-js` | `migrate` and `queue:work` are production commands. | A separate CLI package | You |
| 6 | License | MIT | Familiar, and the same as Bun, Elysia, and Laravel. | Apache 2.0 | You |
| 7 | Ship format | Source plus declarations | See Rationale. | Compiled JavaScript plus declarations | You |
| 8 | Types on exports | Inference allowed | A route's schema decides its handler types. | `isolatedDeclarations` everywhere | You |
| 9 | Bun floor | 1.4.5 | The floor equals what is tested. | 1.4.0 | You |
| 10 | Versioning | One shared version | Matching numbers work together. | Independent versions | You |
| 11 | Reference app | `apps/reference` | One commit changes the framework and its proof. | A separate repository | You |
| 12 | ADR home | The specs | One record for each decision. | `docs/adr/` | You |
| 13 | Package facts | A README in each folder | The record sits beside the code. | One central table | You |
| 14 | Scaffold size | Main package plus a `create-ala` stub | Both names can be reserved early. | Main package only | You |
| 15 | Copyright line | Ala contributors | It never needs editing. | Your own name | You |
| 16 | Agent Skill and MCP search | Declined | Your call. | None | You |
| 17 | Export conditions | `@ala-js/source`, `types`, `bun`, and no `default` | On Node.js, `ERR_PACKAGE_PATH_NOT_EXPORTED` names the package and the subpath. A `default` entry made the error worse (probe 12). | Add `default` pointing at a file that throws | Recommended |
| 18 | Type resolution inside the repository | A custom source condition | Checks read source with no build, and it needs no `composite` projects. | Project references with `bun check -b` | Recommended |
| 19 | Adapter or integration | An adapter implements an Ala contract. An integration only uses the public API. | A test anyone can apply. | One `adapters/` group for everything | Recommended |
| 20 | Home of Kysely and OpenTelemetry | `integrations/` | Neither implements an Ala infrastructure contract. | `adapters/` | Recommended |
| 21 | Vendor library as peer or dependency | Peer when app code imports it directly | The app and the add on must share one copy. | Always a regular dependency | Recommended |
| 22 | Internal walls | Four tiers plus a README list | A new folder only needs a tier number. | An allow list for each folder | Recommended |
| 23 | `erasableSyntaxOnly` | On from day one | It fits the rule against decorators, and adding it later means rewriting code. | Leave it to scope 001 | Recommended |
| 24 | Root type check | One root `tsconfig.json` | One command and one program. | A config and a reference for each package | Recommended |
| 25 | Test placement | Next to the source | It is Bun's default discovery, and tests stay near the code. | A separate `tests/` tree | Recommended |
| 26 | Floor enforcement | A runtime check in `ala-js` | Bun does not check `engines`. | Trust `engines.bun` | Recommended |
| 27 | Declaration tool | `tsc` from `typescript` 7 | It is the only tool that works on stable Bun today. | Wait for `bun build --dts` | Recommended |
| 28 | Templates | Not workspace members, for now | A template must name a real version of `ala-js`. | Workspace members | Recommended |
| 29 | Root export | Tiers 0 and 1 only | A barrel file (one file that exports from many) loads everything it names when run from source. | Export every capability from the root | Cross check, you approved |
| 30 | Runtime check shape | A pure reason function plus a thin assert | Every error path can be tested. | One function with a default parameter, which cannot test the "not Bun" path | Cross check, you approved |
| 31 | Packages outside the Bun server | Format set by scope 035, no runtime import of `ala-js` | Angular tooling runs on Node.js and its code runs in a browser. | One ship format for all packages | Cross check, you approved |
| 32 | Tests that need a server | Skip unless the connection variable is set | `bun test` must pass on a clean clone. | Always require the servers | Cross check, you approved |

## Evidence

### npm names, checked 2026-12-04

| Name | Kind | Result |
|---|---|---|
| `ala` | Package | Taken. Version 1.4.5, last changed 2022-06-13, an unrelated build tool. |
| `alajs` | Package | Taken. Version 2.0.3, last changed 2022-06-13. |
| `@ala` | Scope | Exists, with no public packages. |
| `@alajs` | Scope | Exists, with no public packages. |
| `ala-js` | Package | Free. |
| `@ala-js` | Scope | Free. |
| `create-ala` | Package | Free. |
| `alats`, `ala-kit` | Package and scope | Free. Offered, not chosen. |

Method: a package is free when `https://registry.npmjs.org/<name>` answers 404. A scope is free when `https://registry.npmjs.org/-/org/<name>/package` answers 404 with "Scope not found". A control name that surely does not exist gave that 404, and the known scope `types` gave 200. This endpoint is not a documented promise, so the final proof is creating the organization on npm.

### The Bun docs run ahead of the stable release

| Feature | bun.com docs | Stable Bun 1.4.5 on this machine |
|---|---|---|
| `bun check` | Documented | Works. It never writes files. |
| `bun fmt` | Documented | Works. |
| `bun lint` | Documented | Missing ("Script not found"). |
| `bun compile` | Documented as experimental | Missing ("Script not found"). |
| `bun build --library` | Documented | Unknown flag. |
| `bun build --dts` | Documented | Accepted, but it writes no `.d.ts`. |
| Catalogs | Documented | Work. |
| `engines` | "Not checked" | Not enforced. |
| Provenance in `bun publish` | "Cannot generate provenance statements yet" | Not tested. |

The lesson for later specs: a docs page does not prove a command exists. Confirm with `bun <command> --help` on the target version.

### Probes

All ran in a scratch directory on Bun 1.4.5 with TypeScript 7.0.2 and `@types/bun` 1.4.5. None touched this repository.

1. **Declarations.** `tsc -p tsconfig.build.json` with `emitDeclarationOnly` wrote one `.d.ts` and one map for each source file. An inferred generic return type was written out correctly. The `.d.ts` kept its `./helper.ts` import, and that import resolved.
2. **Tarball.** `bun pm pack` shipped `src` and `dist` and left the test file out.
3. **Outside app.** An app installed the tarball. Bun loaded `node_modules/<package>/src/http/index.ts` through the `bun` condition. `bun check` passed with `noUnusedLocals` and `exactOptionalPropertyTypes` on, although the package source held an unused local, which shows that the app checked the `.d.ts` only. A wrong call failed the check. A deep import outside `exports` was refused. `bun build --compile` made an executable that ran.
4. **Workspace.** A workspace glob with no matching folder was not an error. A catalog supplied the dev dependency versions. With the custom source condition, `bun check` at the root passed with no `dist` built. With the condition cleared, the same check failed, as expected. `bun test` at the root ran tests from two workspaces.
5. **Local command.** Inside an app, `bun ala serve --port 3000` ran a `.ts` bin from the linked package and passed the arguments through.
6. **Build order.** A root script named `build` that runs `bun run --filter '*' build` built the main package before the add on that needed its declarations. It did not call itself, and it skipped a workspace that had no `build` script.
7. **Version rewriting.** In the packed add on, `workspace:^` became `^0.0.1`, `workspace:*` became `0.0.1`, and `catalog:` became `^7.0.2`.
8. **Floor check.** `Bun.semver.satisfies(version, ">=1.4.5")` was true for 1.4.5 and false for 1.4.4 and 1.3.9. The reason function and the assert in the spec passed their three test cases. A version with a default parameter failed: passing `undefined` triggered the default, so the "not Bun" path could not be tested.
9. **Linker.** The workspace install created `node_modules/.bun`, which means Bun used its isolated linker by default. The root resolved `@types/bun` only because the root declared it.
10. **Include pattern.** With `apps/*` in the root `tsconfig.json`, `bun check` saw 5 files and skipped the app. With `apps`, it saw all 7.
11. **Declaration imports.** The `.d.ts` files keep `.ts` in their relative imports. An outside app passed `bun check` in four settings: `bundler` and `nodenext` resolution, each with `skipLibCheck` on and off, and without `allowImportingTsExtensions`. It also passed with `exactOptionalPropertyTypes`, `noUnusedLocals`, and `skipLibCheck: false` together.
12. **A `default` condition.** With a `default` entry that pointed at a file that throws a friendly message, Node.js failed earlier, with "does not provide an export named". Without it, Node.js failed with `ERR_PACKAGE_PATH_NOT_EXPORTED`, which names the package and the subpath. Bun ran the source in both cases.
13. **Prepack.** With `"prepack": "bun run build"`, `bun pm pack` ran the build first and packed the fresh `dist`. `bun pm pack --destination <folder>` wrote the tarball into that folder.

### Cross check

A second model read the draft on 2026-12-04 and returned 12 gaps and 9 concerns. Thirteen fixes went into the spec after you approved them: the root and `create-ala` manifests, the `apps` include pattern, the runtime check's file and shape, the committed outside view script with `prepack`, the tighter import rules (4, 8, 9, 10, 14, 20), the provisional tiers for scope 002, the skip rule for server tests, the honest Node.js error, and the wider docs list in Follow-up.

Not adopted:

- **A `## Requirements` and a `## Build plan` section.** A stack decision spec carries neither by the workflow's own rule. `/develop` derives the scaffold steps, and the Commands and First scaffold sections are the pass bar.
- **A `default` export condition.** Probe 12 showed it makes the Node.js error worse.
- **`@types/bun` as an optional peer.** `ala-js` keeps zero dependencies of every kind. The templates carry `@types/bun`.
- **`exactOptionalPropertyTypes` in the base now.** Scope 001 owns strictness and runs before any public API exists.
- **A `bunfig.toml` that pins the linker.** The default is already the isolated linker (probe 9).
- Two claims did not hold when tested: that the root build script would call itself (probe 6), and that `.ts` imports in declarations might break other app settings (probe 11).

### Versions seen on npm, 2026-12-04

Bun 1.4.5 (released 2026-11-19), `typescript` 7.0.2, `@types/bun` 1.4.5, `elysia` 1.4.32, `kysely` 0.29.9, `@standard-schema/spec` 1.1.0, `@hey-api/openapi-ts` 0.99.0, `@changesets/cli` 3.1.0, `nats` 2.29.3, `@nats-io/transport-node` 3.5.0, `nodemailer` 10.6.3. Only the first three matter to this spec. The rest are a starting point for their owner scopes, which should check again.

## References

**Project sources** (verifiable, in this repo):
- `AGENTS.md`: the architecture constraints and the Bun idioms section.
- `docs/scope/000-stack-and-architecture.md`: the Requirements section and the Done when line.
- `docs/scope/index.md`: the calls that go beyond the requirements, and the first release line (0.1).
- `docs/js-bun-idioms.md`: "Public API decisions", "Bun behaviors to design around", and "Before adding weight".
- `docs/quickstart.md`: what the default API app needs.

**Practices & standards**:
- A short unscoped main package plus a scope for add ons, as Vite, Astro, and Elysia do.
- Conditional exports, with a custom condition for source inside a monorepo.
- One shared version across a family of packages, as Angular does.
- Semantic versioning, with breaking changes allowed in a minor release before 1.0.
- Modular monolith first.
- Create a package at first use, not in anticipation.
- Architecture decision records.

**Links** (web verified on 2026-12-04):
- Bun workspaces: https://bun.com/docs/pm/workspaces.md
- Bun catalogs: https://bun.com/docs/pm/catalogs.md
- Bun `--filter`: https://bun.com/docs/pm/filter.md
- `bun check`: https://bun.com/docs/runtime/check.md
- Bun module resolution and the `bun` export condition: https://bun.com/docs/runtime/module-resolution.md
- `bun publish`: https://bun.com/docs/pm/cli/publish.md
- `bun install` and the `engines` note: https://bun.com/docs/pm/cli/install.md
- `bun create`: https://bun.com/docs/runtime/templating/create.md
- Bun and TypeScript: https://bun.com/docs/typescript.md
- Publishing a package with its types (not yet in stable 1.4.5): https://bun.com/docs/compiler/libraries.md
- The `ala` package on the npm registry: https://registry.npmjs.org/ala
