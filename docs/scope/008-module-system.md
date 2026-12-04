# 008 - Module System · needs a decision

[Scope index](./index.md) · Phase: M1

Business modules with real walls: each module registers explicitly, exposes a public API, and hides its internals, so a modular monolith can be split later. Design it in one pass with [004](./004-container.md) and [007](./007-application-lifecycle-and-providers.md), following the wiring decision in [002](./002-core-contracts.md).

**Done when:** a module registers its provider and routes through explicit imports and follows the app lifecycle. Its setup function receives infrastructure such as the database handle and passes it to the module's services as plain arguments. Registration uses static imports, never a directory scan, so the app also runs as a single file executable. A small module starts flat (`index.ts`, `routes.ts`, and its service or data files) without requiring unused `domain`, `application`, `infrastructure`, or `presentation` folders or base classes, and scales cleanly into layered subdirectories when complexity grows. Two reference modules communicate only through public `index.ts` exports; imports of another module's internals and dependency cycles fail an automated check.

- [ ] Design it (spec): `/architect Module System`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Module architecture**

Each business module should have independent boundaries.

```text
modules/
  employee/
    domain/
    application/
    infrastructure/
    presentation/
    routes.ts
    employee.provider.ts
    index.ts
```

- Explicit module registration.
- Module lifecycle.
- Public module API.
- Internal implementation isolation.
- Cross module contracts.
- No direct access to another module's internal repositories.
- Module dependency validation.

**Dependency rules** (the part this scope covers)

- Domain must not depend on HTTP.
- Application must not depend on database implementations.
- Infrastructure implements application/domain contracts.
- Modules communicate through explicit public contracts.
- No circular module dependencies.

**Default application architecture**

- Modular Monolith with Domain, Application, Infrastructure, and Presentation boundaries.
- Support Laravel familiar conventions such as Controllers, Services, Requests, Models, Policies, Providers, and Resources.

**FR-001 Application Bootstrap** (the part this scope covers)

- Module discovery.

The rest of FR-001 is in [005](./005-configuration.md) and [007](./007-application-lifecycle-and-providers.md).

**Product principles** (the part this scope covers)

- Modular Architecture.
- Modular Monolith First.
- Microservices Ready.

**Product goals** (the part this scope covers)

- Standardize application architecture.
- Support gradual application decomposition.

**Version 1.0 acceptance criteria**

- Criterion 4: Module boundaries are enforced.

**Project success metrics** (the part this scope covers)

- Number of architecture boundary violations.

**Milestones**

- M0 (Architecture and RFC): Module system prototype.
