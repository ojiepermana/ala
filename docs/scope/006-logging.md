# 006 - Logging · needs a decision

[Scope index](./index.md) · Phase: M1

Structured logs from the start, so every later scope reports what it does in the same way.

**Done when:** structured logs have configurable levels and format, and the output target is replaceable. Interleaved requests retain their own correlation IDs. Local output works without a telemetry exporter or an external service.

- [ ] Design it (spec): `/architect Logging`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Non functional requirements: Observability** (the part this scope covers)

- Structured logs.
- Request correlation IDs.

Metrics, distributed tracing, health checks, and readiness checks are in [036](./036-observability.md).

**Version 1.0 acceptance criteria**

- Criterion 15: Logging and observability are integrated.

**Milestones**

- M3 (Release Candidate): Observability.

The requirements place observability in milestone M3. Logging is built early, in M1, because every later scope needs it.

**Packages**

- `packages/logging`
