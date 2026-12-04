# 009 - HTTP Kernel and Engine Adapter · needs a decision

[Scope index](./index.md) · Phase: M1

The framework's own request and response abstraction, with the HTTP engine behind a contract so it can be replaced. The first adapter is for the engine named in the requirements below.

**Done when:** a request travels through the kernel to a handler and back while the core imports nothing from the engine; the adapter passes the HTTP engine conformance tests, and a second minimal engine passes them too; every request gets a correlation id that shows up in its log lines; responses can be streamed.

- [ ] Design it (spec): `/architect HTTP Kernel and Engine Adapter`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Dependency rules** (the part this scope covers)

- Core must not depend on Elysia.
- Domain must not depend on HTTP.
- All external integrations must be replaceable.

**Non goals** (the part this scope covers)

- Replacing Bun runtime.
- Requiring Elysia throughout the application.

**Product principles** (the part this scope covers)

- API First.
- Adapter Based Infrastructure.

**Technology named in the requirements**

- Runtime: Bun
- HTTP Engine: Elysia Adapter

**Implementation strategy** (the part this scope covers)

- First establish the core, container, provider system, module boundaries, and HTTP contracts.

**Non functional requirements: Performance** (the part this scope covers)

- Minimal framework overhead.
- Efficient request lifecycle.
- Streaming support.
- Efficient serialization.
- Configurable concurrency.

**Non functional requirements: Observability** (the part this scope covers)

- Request correlation IDs.

**Version 1.0 acceptance criteria**

- Criterion 5: HTTP engine is replaceable.

**Packages**

- `packages/http`
- `adapters/elysia`
