# 002 - Core Contracts · needs a decision

[Scope index](./index.md) · Phase: Foundation

The framework's version of a data model: the contracts between the core and everything replaceable (application, container, provider, module, HTTP engine), plus the pattern each adapter uses to prove it honors its contract. This is the most expensive thing to redo later.

**Done when:** the first contracts are exported from `contracts` and depend on no adapter; one sample adapter passes a conformance test written against its contract; later scopes can add their own contracts the same way.

- [ ] Design it (spec): `/architect Core Contracts`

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
