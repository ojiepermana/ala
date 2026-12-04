# 040 - Documentation · needs a decision

[Scope index](./index.md) · Phase: M3

The official docs: how to start, a guide for each capability, and the architecture behind it all.

**Done when:** a new developer can go from install to a working CRUD module by following the docs alone; every package has a guide and an API reference; the architecture decisions and the dependency rules are published; code samples in the docs are checked automatically.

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
