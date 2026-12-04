# 040 - Documentation · needs a decision

[Scope index](./index.md) · Phase: M3

The official docs: how to start, a guide for each capability, and the architecture behind it all.

**Done when:** the [employee quickstart](../quickstart.md) contains runnable snippets from the reference app and passes its trial: at least 4 of 5 new JS developers each build a persistent endpoint, explain its validation error and pass `bun test` within 15 minutes without Docker or maintainer help. Run the first trial as soon as the early slice works and repeat for release. Full docs cover CRUD, every package's guide and API, the architecture decisions and boundary rules; examples are checked automatically. Each journey in the [scope index](./index.md#what-to-prove-first) has its own timed page, like the quickstart. A page for developers who come from Laravel maps each familiar concept to its Ala equivalent and says plainly what is absent (no Active Record models, no static facades).

- [ ] Design it (spec): `/architect Documentation`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Non functional requirements: Maintainability** (the part this scope covers)

- Architecture documentation.

**Engineering governance** (the part this scope covers)

- Every major architectural decision must have an Architecture Decision Record (ADR).
- Every new package must define:
  - Responsibility.
  - Public API.
  - Dependencies.
  - Contracts.
  - Testing requirements.
  - Compatibility policy.

**Version 1.0 acceptance criteria**

- Criterion 17: Documentation is complete.

**Milestones**

- M3 (Release Candidate): Documentation.
- M4 (Version 1.0): Official documentation.
