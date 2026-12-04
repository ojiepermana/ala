# 024 - Authorization · needs a decision

[Scope index](./index.md) · Phase: M2

Decide what a signed in user may do: roles and permissions, gates for simple checks, and policies tied to a resource.

**Done when:** roles and permissions can be assigned and checked. An employee policy can be tested as a function of the actor and record without an HTTP request, container or base class. Gates and policies protect routes and individual records; a denial becomes the standard forbidden error at the HTTP boundary.

- [ ] Design it (spec): `/architect Authorization`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-009 Authorization** (the part this scope covers)

- Roles.
- Permissions.
- Policies.
- Gates.
- Resource authorization.

Multi tenant authorization is in [025](./025-multi-tenant-authorization.md).

**Version 1.0 acceptance criteria**

- Criterion 8: Authentication and authorization work.

**Milestones**

- M2 (Framework Beta): Authorization.

**Packages**

- `packages/authorization`
