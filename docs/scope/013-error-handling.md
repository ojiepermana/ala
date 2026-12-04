# 013 - Error Handling · needs a decision

[Scope index](./index.md) · Phase: M1

One place where exceptions become responses, so every API error looks the same to a client.

**Done when:** any thrown error, expected or not, becomes a response in one standard error shape with the right status; validation, not found, and forbidden errors each map predictably; unexpected errors are logged with their correlation id and never leak internals to the client.

- [ ] Design it (spec): `/architect Error Handling`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-005 Controllers** (the part this scope covers)

- Exception handling.

**FR-006 Validation** (the part this scope covers)

- Consistent validation errors.

**FR-015 OpenAPI** (the part this scope covers)

- Error response schemas.

**Frontend integration** (the part this scope covers)

- Standardized API errors.

**Non functional requirements: Reliability** (the part this scope covers)

- Consistent exception handling.

**Milestones**

- M1 (Framework Alpha): Error handling.
