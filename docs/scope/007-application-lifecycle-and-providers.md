# 007 - Application Lifecycle and Providers · needs a decision

[Scope index](./index.md) · Phase: M1

The boot sequence of an app: providers register services and adapters, boot in dependency order, and the app shuts down gracefully.

**Done when:** providers register and then boot in a predictable order that respects their declared dependencies; a missing provider dependency stops startup with a clear message; on a stop signal the app finishes work in flight and releases resources in reverse order; the reference app wires every service through providers.

- [ ] Design it (spec): `/architect Application Lifecycle and Providers`

**PRD:** FR-001 · FR-003 · V1 criteria 2 and 14 · packages `foundation`, `core`
