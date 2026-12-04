# 036 - Observability · needs a decision

[Scope index](./index.md) · Phase: M3

See what a running app is doing: metrics, traces that follow a request across services, and endpoints that say whether the app is alive and ready.

**Done when:** one request produces a trace that links its HTTP, database, and queue work under one correlation id; core metrics are exported through the open telemetry standard named in the requirements below; health and readiness checks report the state of the app and of what it depends on.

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
