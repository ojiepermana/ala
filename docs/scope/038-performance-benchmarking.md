# 038 - Performance Benchmarking · needs a decision

[Scope index](./index.md) · Phase: M3

Measure what the framework costs on top of the runtime, and stop it from getting slower without anyone noticing.

**Done when:** measure both the default `Bun.serve` API app and the optional Elysia adapter against a raw `Bun.serve` baseline with the same payloads, database, and Bun version. Report startup, memory, and request latency for a plain route, a validated route, and a database read and write. Record the starter's direct and transitive runtime dependency counts separately from development tools to verify that native Bun adapters (`Bun.SQL`, `Bun.redis`, `Bun.s3`) keep runtime bloat near zero. Repeat on the same host and workload; exceeding a budget agreed in the spec fails the check.

- [ ] Design it (spec): `/architect Performance Benchmarking`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Non functional requirements: Performance**

- Minimal framework overhead.
- Efficient request lifecycle.
- Connection pooling.
- Streaming support.
- Efficient serialization.
- Configurable concurrency.

**Project success metrics** (the part this scope covers)

- Framework overhead under representative workloads.

**Milestones**

- M3 (Release Candidate): Performance benchmarking.
