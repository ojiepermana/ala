# 004 - Container · needs a decision

[Scope index](./index.md) · Phase: M1

Dependency injection that is explicit and typed: you bind a contract to an implementation and the container builds the object graph for you.

**Done when:** singleton, transient and scoped lifetimes work. A typed runtime token and explicit factory bind an interface without reflection or decorators; functions and constructors receive the resulting dependency. The reference app wires services at startup, names cycles in errors and runs lifecycle hooks in order. A test pauses two requests with distinct identities at an `await`, resumes both and proves neither sees the other's scoped state.

- [ ] Design it (spec): `/architect Container`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-002 Dependency Injection**

- Singleton.
- Transient.
- Scoped.
- Constructor injection.
- Interface binding.
- Factory binding.
- Circular dependency detection.
- Lifecycle hooks.

**Product principles** (the part this scope covers)

- Explicit Dependency Injection.

**Technology named in the requirements**

- Dependency Injection: Ala Container

**Version 1.0 acceptance criteria**

- Criterion 3: Dependency injection is reliable.

**Milestones**

- M0 (Architecture and RFC): DI prototype.
- M1 (Framework Alpha): Container.

**Packages**

- `packages/container`
