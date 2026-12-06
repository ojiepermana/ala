# Scope: Ala Framework

Ala is an application framework on Bun and TypeScript with a developer experience that feels familiar to Laravel developers. It serves teams that build enterprise apps, SaaS platforms, and APIs as a modular monolith they can split later. This scope breaks the product requirements (`BUN-PRD-001`, version 0.1.0) into 43 numbered scopes, one file each, plus [043](./043-authentication-starter.md), which a design review added. The whole product is described in the [README](../../README.md), and each scope file carries the requirements it covers.

**Build approach:** Tracer Bullet (prove one thin real thread through every layer first, then thicken one segment at a time).
**Workflow:** GA (after develop: check verify, then test, then a fresh model check review, then document). The project default level of rigor. `/architect` is the recommended first stop for a scope with a real decision, but skippable when you already know the build. Any scope can carry its own tag (e.g. `· Beta`) to do more or less.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a scope, use `/develop` and skip `/architect`. You decide when a scope is `done`._

## What to prove first

Use the [JavaScript and Bun design guide](../js-bun-idioms.md) when designing and reviewing any scope. Its [table of Bun behaviors](../js-bun-idioms.md#bun-behaviors-to-design-around) lists what was checked on Bun 1.4.5 and which scope owns each one. The requirements in each file remain the delivery commitments. The criteria above them describe how to meet those commitments without making every feature a cost of the default API app.

| When | Evidence to collect |
|---|---|
| Before settling the contracts in [002](./002-core-contracts.md) | Read the [one page employee quickstart](../quickstart.md) from the app author's side. Use its call sites to decide which contracts the first route actually needs, without requiring container tokens or four layer folders for a small module. Write that code for real first, plus five day two call sites (a protected route, a dispatched job, a sent mail, a policy check, a test that uses a fake). Settle wiring once, for [004](./004-container.md), [007](./007-application-lifecycle-and-providers.md), and [008](./008-module-system.md) together. |
| In [003](./003-walking-skeleton.md) | Boot the real reference app; one validated route calls an injected service through the default `Bun.serve` HTTP engine, and [009](./009-http-kernel-and-engine-adapter.md) later proves the Elysia adapter against the same contract. Prove the error path and shutdown. Keep persistence and client generation out of this skeleton. |
| Immediately after 003, before expanding the subsystems | Make the quickstart runnable: borrow only the flat module scaffold from [015](./015-scaffolding-and-generators.md), the parameterized `Bun.SQL` tagged template write and migration from [016](./016-database-connections-and-transactions.md) and [017](./017-migrations-and-seeders.md), the first slice of `db:types` from [018](./018-query-builder-and-repositories.md), and the portless HTTP and SQLite test harness from [034](./034-testing-utilities.md). Try it with five new JS developers as described in the quickstart. Fix the defaults where people get stuck. [040](./040-documentation.md) owns the guide and repeat trials. |
| Before settling the schema API in [012](./012-validation.md) | Use a Standard Schema compatible validator on that same POST route to generate OpenAPI and a framework agnostic TypeScript client. Rename a public response field, regenerate, and confirm the unchanged consumer no longer type checks. [033](./033-openapi.md) and [035](./035-frontend-sdk-and-angular-integration.md) later expand this proof to all routes and Angular. |
| After the employee proof, one journey at a time | Build by user journey, not by package. First, sign in and call a protected route: borrow from [020](./020-authentication-core.md), [021](./021-token-authentication.md), and [024](./024-authorization.md). Second, send a welcome mail from a job: borrow from [026](./026-events.md), [027](./027-queue.md), and [032](./032-mail-and-notifications.md). Third, call the API from a frontend with the generated client: borrow from [033](./033-openapi.md) and [035](./035-frontend-sdk-and-angular-integration.md). Each journey gets its own timed page, like the quickstart, owned by [040](./040-documentation.md). |
| As each M2 adapter contract lands | Borrow the fake pattern from [034](./034-testing-utilities.md) so events ([026](./026-events.md)), queues ([027](./027-queue.md)), cache ([028](./028-cache.md)), storage ([029](./029-storage.md)), and mail ([032](./032-mail-and-notifications.md)) each ship with deterministic in memory fakes and zero broker local or SQL defaults from day one. |

These are early slices of the owning scopes, not new scopes or reasons to mark an entire subsystem done.

**First release for outside developers (0.1).** The employee proof plus token sign in, the SQL queue, the portless test harness, and the generated client. Nothing else has to be finished before someone outside the team can try Ala. This line says when to publish a first version. It does not mark any scope `done`.

## At a glance

| # | Feature | Phase | Status |
|---|---------|-------|--------|
| 000 | [Stack and Architecture](./000-stack-and-architecture.md) | Foundation | done |
| 001 | [Coding Standards and Tooling](./001-coding-standards-and-tooling.md) | Foundation | done |
| 002 | [Core Contracts](./002-core-contracts.md) | Foundation | done |
| 003 | [Walking Skeleton](./003-walking-skeleton.md) | Skeleton | done |
| 004 | [Container](./004-container.md) | M1 | in-progress |
| 005 | [Configuration](./005-configuration.md) | M1 | in-progress |
| 006 | [Logging](./006-logging.md) | M1 | in-progress |
| 007 | [Application Lifecycle and Providers](./007-application-lifecycle-and-providers.md) | M1 | planned |
| 008 | [Module System](./008-module-system.md) | M1 | planned |
| 009 | [HTTP Kernel and Engine Adapter](./009-http-kernel-and-engine-adapter.md) | M1 | planned |
| 010 | [Routing and Middleware](./010-routing-and-middleware.md) | M1 | planned |
| 011 | [Controllers and Resources](./011-controllers-and-resources.md) | M1 | planned |
| 012 | [Validation](./012-validation.md) | M1 | planned |
| 013 | [Error Handling](./013-error-handling.md) | M1 | planned |
| 014 | [CLI](./014-cli.md) | M1 | planned |
| 015 | [Scaffolding and Generators](./015-scaffolding-and-generators.md) | M1 | planned |
| 016 | [Database Connections and Transactions](./016-database-connections-and-transactions.md) | M2 | planned |
| 017 | [Migrations and Seeders](./017-migrations-and-seeders.md) | M2 | planned |
| 018 | [Query Builder and Repositories](./018-query-builder-and-repositories.md) | M2 | planned |
| 019 | [Database Drivers](./019-database-drivers.md) | M2 | planned |
| 020 | [Authentication Core](./020-authentication-core.md) | M2 | planned |
| 021 | [Token Authentication](./021-token-authentication.md) | M2 | planned |
| 022 | [Session Authentication](./022-session-authentication.md) | M2 | planned |
| 023 | [OAuth2 and OIDC](./023-oauth2-and-oidc.md) | M2 | planned |
| 024 | [Authorization](./024-authorization.md) | M2 | planned |
| 025 | [Multi Tenant Authorization](./025-multi-tenant-authorization.md) | M2 | planned |
| 026 | [Events](./026-events.md) | M2 | planned |
| 027 | [Queue](./027-queue.md) | M2 | planned |
| 028 | [Cache](./028-cache.md) | M2 | planned |
| 029 | [Storage](./029-storage.md) | M2 | planned |
| 030 | [HTTP Protection](./030-http-protection.md) | M2 | planned |
| 031 | [Scheduler](./031-scheduler.md) | M2 | planned |
| 032 | [Mail and Notifications](./032-mail-and-notifications.md) | M2 | planned |
| 033 | [OpenAPI](./033-openapi.md) | M2 | planned |
| 034 | [Testing Utilities](./034-testing-utilities.md) | M3 | planned |
| 035 | [Frontend SDK and Angular Integration](./035-frontend-sdk-and-angular-integration.md) | M3 | planned |
| 036 | [Observability](./036-observability.md) | M3 | planned |
| 037 | [Security Hardening and Audit Logging](./037-security-hardening-and-audit-logging.md) | M3 | planned |
| 038 | [Performance Benchmarking](./038-performance-benchmarking.md) | M3 | planned |
| 039 | [Reference Application and Deployment](./039-reference-application-and-deployment.md) | M3 | planned |
| 040 | [Documentation](./040-documentation.md) | M3 | planned |
| 041 | [Starter Templates](./041-starter-templates.md) | M4 | planned |
| 042 | [Release Policy and Version 1.0](./042-release-policy-and-version-1.md) | M4 | planned |
| 043 | [Authentication Starter](./043-authentication-starter.md) | M4 | planned |

## Phases

The scope number is the order for completing each capability. The early proofs above can borrow a small piece before its owner is complete. Phases follow the milestones in the requirements.

- **Foundation** (000 to 002, milestone M0 Architecture and RFC) · 3 of 3 done. The ground everything stands on: the workspace, the standards, and the contracts.
- **Skeleton** (003, milestone M0 Architecture and RFC) · 1 of 1 done. One thin real thread through every layer, running in the reference app.
- **M1** (004 to 015, milestone M1 Framework Alpha) · 0 of 12 done. Thicken the core and the HTTP path, then the command line.
- **M2** (016 to 033, milestone M2 Framework Beta) · 0 of 18 done. Data, identity, and the application services.
- **M3** (034 to 040, milestone M3 Release Candidate) · 0 of 7 done. Prove it: testing, frontend, observability, security, performance, a real deployment, and docs.
- **M4** (041 to 043, milestone M4 Version 1.0) · 0 of 3 done. Stabilize and release. [043](./043-authentication-starter.md) carries the next free number but completes beside 041, before the release in 042.

Several calls here go beyond what the requirements say, so change them if you disagree:

- Cohesive zero dependency core capabilities in [000](./000-stack-and-architecture.md) expose clean subpath exports rather than requiring apps to install dozens of tiny standalone packages, while optional vendor adapters and integrations remain separate installable packages.
- Native `Bun.serve` ships as the default zero dependency HTTP engine in [009](./009-http-kernel-and-engine-adapter.md), and the required Elysia adapter passes the exact same contract suite without placing an extra framework on the default request path. It stays a thin host for the same kernel and does not shape its contracts.
- Wiring is one decision. [002](./002-core-contracts.md) settles how a module's setup function hands infrastructure to its services, and [004](./004-container.md), [007](./007-application-lifecycle-and-providers.md), and [008](./008-module-system.md) are designed in one pass from it, so the container, providers, and modules do not grow into three overlapping abstractions.
- A handler returns plain data that is checked against its response schema ([012](./012-validation.md)). A raw `Response` is the escape hatch for streams, Server Sent Events, and files.
- The database contract an app sees is the `Bun.SQL` tagged template shape ([016](./016-database-connections-and-transactions.md)), and [019](./019-database-drivers.md) is a conformance suite with a list of dialect differences rather than three wrapper packages.
- One application key and signer live in [005](./005-configuration.md), and one lock contract in [028](./028-cache.md). Every scope that signs or locks shares them.
- The scheduler ([031](./031-scheduler.md)) builds on native `Bun.cron` and adds a long running `schedule:work` beside the `schedule:run` the requirements name.
- Test fakes belong to an app instance, not a global static ([034](./034-testing-utilities.md)), so tests can run side by side.
- The deployment target is a single file executable ([014](./014-cli.md), [039](./039-reference-application-and-deployment.md)), so modules, commands, and migrations register through static imports.
- [043](./043-authentication-starter.md) is not in the requirements. It adds generated registration, sign in, password reset, and email verification as code the app owns.
- Logging (006) moves forward from the M3 observability work, because every later scope needs to log; similarly, portless HTTP test helpers and contract fakes are borrowed early from Testing Utilities ([034](./034-testing-utilities.md)) as each M1 and M2 capability lands rather than waiting until M3 to make features testable.
- Sessions ([022](./022-session-authentication.md)), Queue ([027](./027-queue.md)), Cache ([028](./028-cache.md)), and Mail ([032](./032-mail-and-notifications.md)) include memory, log, or SQL (`Bun.SQL`) drivers so an app runs locally and on a single server without requiring Redis, NATS, or SMTP first; Redis and S3 adapters build on native `Bun.redis` and `Bun.s3` clients where supported.
- HTTP Protection (030), Scheduler (031), and Mail and Notifications (032) have no milestone in the requirements, so they sit near the end of M2. HTTP Protection follows the authentication scopes it guards, and the other two follow the queue and cache they lean on.

## Deferred

Out of scope for the current build pass, kept so the plan stays honest.

- **Real time WebSockets and broadcasting**: bidirectional channels on top of `Bun.serve` native WebSockets (one way HTTP streaming and Server Sent Events are covered in [009](./009-http-kernel-and-engine-adapter.md), [011](./011-controllers-and-resources.md), and [033](./033-openapi.md)) · needs a decision
- **MCP integration**: `integrations/mcp` is in the package list of the requirements but has no requirement, milestone, or acceptance criterion · needs a decision
- **Encryption with the application key**: an encrypter (AES GCM) beside the signer in [005](./005-configuration.md), for encrypted cookies or stored values. No requirement asks for it yet, and the key format already leaves room · from spec 0006
- **Service extraction**: tooling and guidance for moving a module out into its own service (the product principle "Microservices Ready") · needs a decision

## Legend

**Scope and feature.** Each numbered scope is one feature in the words of the workflow. Skills find it by its row in the table above and by its file.

**Numbering.** Three digits, in build order, written as `000 - Name` in the heading and `000-name.md` as the file. A new scope takes the next free number. A number is never reused.

**The decision box.** Every scope has exactly one, the box whose label ends with `(spec)`. Its wording varies (`Design it (spec)` normally, `Decide the stack (spec)` on 000), so skills find it by that `(spec)` ending, never by an exact label. Every other box is an execution box, and `/architect` never ticks one.

**Scope lifecycle**: the scope file updates as the work moves. Each row is what it shows and who sets it.

| State | Set by | The scope file shows |
|---|---|---|
| `planned` · needs a decision | `/scope` | one box: `Design it (spec): /architect <scope>` |
| `in-progress` (designed) | **`/architect` at spec capture** | `Design it` ticked; spec linked; `Build it: /develop <scope>` with **2 to 5 milestones**; then `Verify it`, `Test it`, `Review it`, and `Document it` |
| `in-progress` (building) | `/develop` | milestone boxes tick one by one; code pointer filled |
| `in-progress` (verified) | `/check verify` | `Build it` and its milestones ticked; `Verify it` ticked |
| `done` | **you, when you decide it is** (any skill sets it when you say so); `/sync` reconciles | the boxes you ran are ticked and the skipped ones are marked skipped; after `/test` is the suggested point to call it done |

- **Next step** = the first unticked box (always a command or a tracked milestone).
- **needs a decision** = run `/architect` first; otherwise go straight to `/develop` (or `/audit` for standards and tooling). The tag drops once the spec is captured.
- **Build tasks live in the spec's `## Build plan`, not here**: a scope file carries only the milestone rollup.
- **Status** `planned` → `in-progress` → `done`, plus `existing` (built before this workflow) and `dropped` (taken out of scope, kept for history).
- **Workflow tier tag** beside a heading (e.g. `· Beta`) sets the rigor of that one scope above or below the project default; no tag inherits GA. Tier names describe rigor. They are not the milestones of the same name (Framework Alpha and Framework Beta).
- **Workflow** (header line) is the project default, what runs after `/develop`: **Prototype** = nothing; **Alpha** = `/check verify`; **Beta** = `/check verify` then `/test`; **GA** = adds a fresh model `/check review` then `/document`. A scope built on a decision that is not ratified yet (an `Assumed` spec) stays flagged, but that never blocks `done`.
- **Pointer line** (`spec <n> · code in <path>`): the spec link is added by `/architect`, the code path by `/develop`. The **Requirements** section at the end of each scope file holds the product requirements that scope covers, and `/architect` reads it as the input for the spec.
