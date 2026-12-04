# 036 - Observability · needs a decision

[Scope index](./index.md) · Phase: M3

See what a running app is doing: metrics, traces that follow a request across services, and endpoints that say whether the app is alive and ready.

**Done when:** with OpenTelemetry enabled, a trace links one request to its database and queued work under one correlation ID, and core metrics are exported. Health and readiness report on the app and its configured dependencies. With export disabled, local request logs and health checks still work without loading an exporter or contacting a collector. Bun documents no OpenTelemetry support and stubs `async_hooks.createHook`, so automatic instrumentation cannot be relied on. Spans come from the `node:diagnostics_channel` events that the HTTP kernel ([009](./009-http-kernel-and-engine-adapter.md)), database ([016](./016-database-connections-and-transactions.md)), and queue ([027](./027-queue.md)) already publish; the telemetry package only subscribes.

- [ ] Design it (spec): `/architect Observability`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Non functional requirements: Observability** (the part this scope covers)

- Metrics.
- Distributed tracing.
- Health checks.
- Readiness checks.

Structured logs and request correlation IDs are in [006](./006-logging.md) and [009](./009-http-kernel-and-engine-adapter.md).

**Technology named in the requirements**

- Observability: OpenTelemetry

**Version 1.0 acceptance criteria**

- Criterion 15: Logging and observability are integrated.

**Milestones**

- M3 (Release Candidate): Observability.

**Packages**

- `packages/telemetry`
