# 036 - Observability · needs a decision

[Scope index](./index.md) · Phase: M3

See what a running app is doing: metrics, traces that follow a request across services, and endpoints that say whether the app is alive and ready.

**Done when:** one request produces a trace that links its HTTP, database, and queue work under one correlation id; core metrics are exported through the open telemetry standard the PRD names; health and readiness checks report the state of the app and of what it depends on.

- [ ] Design it (spec): `/architect Observability`

**PRD:** section 10 (Observability) · V1 criterion 15 · package `telemetry`
