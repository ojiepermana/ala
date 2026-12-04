# 006 - Logging · needs a decision

[Scope index](./index.md) · Phase: M1

Structured logs from the start, so every later scope reports what it does in the same way.

**Done when:** log lines are structured, have levels, and carry shared context such as a request correlation id; the output target sits behind a contract and can be replaced; config sets the level and format per environment.

- [ ] Design it (spec): `/architect Logging`

**PRD:** section 10 (Observability: structured logs, request correlation IDs) · package `logging`
