# 009 - HTTP Kernel and Engine Adapter · needs a decision

[Scope index](./index.md) · Phase: M1

Use Web `Request` and `Response` as the public HTTP abstraction, with native `Bun.serve` as the default zero dependency engine and Elysia supported as a replaceable adapter. Ala supplies routing, validated data, and request context, not a second set of HTTP objects.

**Done when:** `await app.fetch(request)` returns a standard `Response` without a listening port. Native `Bun.serve` runs by default with zero external framework dependencies, and the Elysia adapter passes the exact same contract suite, including streamed responses, Server Sent Events (`text/event-stream`), and request cancellation. Correlation IDs reach the logs, and the core imports no external HTTP framework. The spec decides who matches routes: Ala's own matcher, or native `Bun.serve` routes compiled from Ala's route table. Either way a request resolves the same through `app.fetch(new Request(...))` and through the listening server, and nothing in the kernel depends on a `BunRequest` only property such as `params` or `cookies`. The Elysia adapter stays a thin host for the same kernel and does not shape its contracts. The kernel publishes request start, end, and error on `node:diagnostics_channel`, so [036](./036-observability.md) can trace it later without patching.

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
