# 007 - Application Lifecycle and Providers · needs a decision

[Scope index](./index.md) · Phase: M1

The boot sequence of an app: providers register services and adapters, boot in dependency order, and the app shuts down gracefully. Design it in one pass with [004](./004-container.md) and [008](./008-module-system.md), following the wiring decision in [002](./002-core-contracts.md).

**Done when:** the reference app's providers wire dependencies explicitly, then boot in declared dependency order. A provider is a plain function that receives what it needs and returns what it registers; no class or base class is required. A missing dependency stops startup with a clear message. Importing a provider alone does not open a connection or start a listener; on shutdown, the app finishes work in flight and releases resources in reverse order.

- [ ] Design it (spec): `/architect Application Lifecycle and Providers`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-001 Application Bootstrap** (the part this scope covers)

- Application initialization.
- Provider registration.
- Lifecycle management.
- Graceful shutdown.

Configuration loading and environment management are in [005](./005-configuration.md). Module discovery is in [008](./008-module-system.md).

**FR-003 Service Providers**

- Register application services.
- Register infrastructure adapters.
- Bootstrap services.
- Manage provider dependencies.
- Support application lifecycle.

**Non functional requirements: Reliability** (the part this scope covers)

- Graceful shutdown.

**Version 1.0 acceptance criteria**

- Criterion 2: Application bootstrap works consistently.
- Criterion 14: Graceful shutdown works.

**Milestones**

- M1 (Framework Alpha): Core, bootstrap, providers.

**Packages**

- `packages/foundation`
- `packages/core`
