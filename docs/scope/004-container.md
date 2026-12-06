# 004 - Container

[Scope index](./index.md) · Phase: M1 · spec [0005](../specs/0005-container/index.md) · code `packages/ala-js/src/container/`, `packages/ala-js/src/http/`, `packages/ala-js/src/core/`, `apps/reference/`

Dependency injection that is explicit and typed: you bind a contract to an implementation and the container builds the object graph for you. Design it in one pass with [007](./007-application-lifecycle-and-providers.md) and [008](./008-module-system.md), following the wiring decision in [002](./002-core-contracts.md): wiring is one decision, not three abstractions.

**Done when:** singleton, transient, and scoped lifetimes work. A typed runtime token and explicit factory bind a replaceable contract without reflection or decorators, while intra module functions and services can collaborate directly without mandatory token boilerplate. Constructor injection means an explicit factory passes the arguments; version 1 has no automatic wiring from reflection or type metadata. Controlled `AsyncLocalStorage` propagation carries read only request metadata without exposing mutable global facades. The reference app wires services at startup, names cycles in errors, and runs lifecycle hooks in order. A test pauses two requests with distinct identities at an `await`, resumes both, and proves neither sees the other's scoped state.

- [x] Design it (spec): `/architect Container`
- [x] Build it: `/develop Container`
  - [x] The thin thread: token, singleton, `build()` into `provide`, and the reference app's store behind a token (AC-1, AC-2, AC-13)
  - [x] Scopes through the kernel: scoped lifetime, `context.scope`, request metadata, and `createApp({ scopes })` (AC-4, AC-8, AC-10, AC-11)
  - [x] Transient, the graph check with its error messages, and boundary rule 25 (AC-3, AC-5, AC-11, AC-12)
  - [x] Lifecycle and overrides: dispose order, `stop()`, build failure cleanup, `override` (AC-6, AC-7, AC-10)
  - [x] The reference audit trail, the two request isolation test, READMEs, and the outside view (AC-9, AC-13, AC-14)
- [ ] Verify it: `/check verify Container`
- [ ] Test it: `/test Container`
- [ ] Review it (fresh model): `/check review Container`
- [ ] Document it: `/document Container`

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
