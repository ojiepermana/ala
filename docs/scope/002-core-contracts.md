# 002 - Core Contracts

[Scope index](./index.md) · Phase: Foundation · spec [0003](../specs/0003-core-contracts/index.md) · code `packages/ala-js/src/http/`, `packages/ala-js/src/testing/`, `scripts/boundaries/rules.ts`

Start from the [employee quickstart](../quickstart.md) before defining the first application, container, provider, module and HTTP engine contracts. For each one, point to the caller or replaceable boundary that needs it. Write the quickstart's real code first (routes, service, migration, test), plus five day two call sites (a protected route, a dispatched job, a sent mail, a policy check, and a test that uses a fake), and let those call sites choose the contracts.

**Done when:** the first contracts depend on no adapter; an engine can hand a Web `Request` to the app and receive a `Response` without exposing a vendor type; one sample adapter passes a test written against the contract alone. Plain functions and internal module services need no container tokens to collaborate, and later capabilities add contracts along with their test fakes at first use rather than in anticipation of a package. The spec settles three questions those call sites raise. First, how a module service receives infrastructure such as the database handle: as a plain argument from the module's setup function, with no token, static facade, or ambient lookup, so a test can pass an isolated database. Second, what a handler returns (decided with [012](./012-validation.md)). Third, who matches routes (decided with [009](./009-http-kernel-and-engine-adapter.md)). Container, provider, and module wiring is designed here as one decision that [004](./004-container.md), [007](./007-application-lifecycle-and-providers.md), and [008](./008-module-system.md) then build.

- [x] Design it (spec): `/architect Core Contracts`
- [x] Build it: `/develop Core Contracts`
  - [x] HTTP boundary contracts and the native `Bun.serve` engine (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-9)
  - [x] Engine conformance suite, its self test, and the `bunEngine` run (AC-7)
  - [x] Outside view for the new subpaths and boundary rule 24 (AC-1, AC-8, AC-10)
- [x] Verify it: `/check verify Core Contracts`
- [x] Test it: `/test Core Contracts`
- [x] Review it (fresh model): `/check review Core Contracts`
- [x] Document it: `/document Core Contracts`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Framework layers, from the developer down to the runtime**

- Developer Experience
- Application Layer
- Framework Core
- Infrastructure Adapter Layer
- Bun Runtime

**Dependency rules**

- Core must not depend on Elysia.
- Domain must not depend on HTTP.
- Application must not depend on database implementations.
- Infrastructure implements application/domain contracts.
- Modules communicate through explicit public contracts.
- No circular module dependencies.
- All external integrations must be replaceable.

**Product principles** (the part this scope covers)

- Database Independence.
- Explicit Dependency Injection.
- Adapter Based Infrastructure.

**Product goals** (the part this scope covers)

- Make infrastructure replaceable.

**Engineering governance** (the part this scope covers)

- Every new package must define:
  - Responsibility.
  - Public API.
  - Dependencies.
  - Contracts.
  - Testing requirements.
  - Compatibility policy.
- Every new adapter must have conformance tests against its corresponding contract.

**Project success metrics** (the part this scope covers)

- Test coverage of framework contracts.

**Milestones**

- M0 (Architecture and RFC): API design.

**Packages**

- `packages/core`
- `packages/contracts`
- `packages/support`
