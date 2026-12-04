# 005 - Configuration · needs a decision

[Scope index](./index.md) · Phase: M1

Load settings and environment values once at startup and hand them to the rest of the app in typed form, with secrets kept out of code.

**Done when:** config files and environment values load per environment; a missing or invalid required value stops startup with a clear message; code reads typed config through the container; secrets never appear in logs or error output.

- [ ] Design it (spec): `/architect Configuration`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-001 Application Bootstrap** (the part this scope covers)

- Configuration loading.
- Environment management.

The rest of FR-001 is in [007](./007-application-lifecycle-and-providers.md) and [008](./008-module-system.md).

**Non functional requirements: Security** (the part this scope covers)

- Secret management.

**Milestones**

- M1 (Framework Alpha): Configuration.

**Packages**

- `packages/config`
