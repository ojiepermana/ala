# 004 - Container · needs a decision

[Scope index](./index.md) · Phase: M1

Dependency injection that is explicit and typed: you bind a contract to an implementation and the container builds the object graph for you.

**Done when:** singleton, transient, and scoped lifetimes work; constructor injection, interface binding, and factory binding resolve correctly; a circular dependency fails with a clear message that names the cycle; lifecycle hooks fire in order; the reference app resolves all its services through the container.

- [ ] Design it (spec): `/architect Container`

**PRD:** FR-002 · V1 criterion 3 · package `container`
