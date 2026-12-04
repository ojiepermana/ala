# 013 - Error Handling · needs a decision

[Scope index](./index.md) · Phase: M1

One place where exceptions become responses, so every API error looks the same to a client.

**Done when:** the HTTP boundary maps errors to a standard `Response` with the right status. An empty employee name produces `422` and a field error for `name`; not found and forbidden map predictably. Unexpected errors are logged with the request's correlation ID without leaking internals. Functions and controllers use the same mapping, and domain errors do not import HTTP.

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
