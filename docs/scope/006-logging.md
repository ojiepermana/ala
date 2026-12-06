# 006 - Logging

[Scope index](./index.md) · Phase: M1 · spec [0007](../specs/0007-logging/index.md) · code `packages/ala-js/src/logging/`, `packages/ala-js/src/testing/`, `packages/ala-js/src/http/`, `packages/ala-js/src/core/`, `apps/reference/`

Structured logs from the start, so every later scope reports what it does in the same way.

**Done when:** structured logs have configurable levels and format, and the output target is replaceable. Interleaved requests retain their own correlation IDs. Local output works without a telemetry exporter or an external service.

- [x] Design it (spec): `/architect Logging`
- [x] Build it: `/develop Logging`
  - [x] The thin thread: `createLogger`, the memory sink, and the reference app logging a request with its own ID (AC-1, AC-3, AC-5, part of AC-15)
  - [x] Output: the console sink with JSON and pretty formats, and the `ala-js/logging` subpath (AC-9, AC-10, part of AC-17)
  - [x] Safe records: value conversion, errors, redaction, levels, and child loggers (AC-2, AC-4, AC-6, AC-7, AC-8)
  - [x] Failure handling, flush and close, and the optional logger in the kernel, the engine, and `serve` (AC-11, AC-12, AC-14)
  - [x] The sink conformance suite, boundary rule 26, the reference config, READMEs, and the outside view (AC-13, AC-15, AC-16, AC-17)
- [x] Verify it: `/check verify Logging`
- [x] Test it: `/test Logging`
- [x] Review it (fresh model): `/check review Logging`
- [x] Document it: `/document Logging`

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
