# 025 - Multi Tenant Authorization · needs a decision

[Scope index](./index.md) · Phase: M2

Keep each tenant's users and data apart, so one app can serve many organizations safely.

**Done when:** in a tenant enabled app, each tenant request resolves its tenant and scopes roles, permissions and record access to it. Two tenants' requests pause at the same `await` and resume with their original contexts. Neither can read or change the other's employee, including through a route resolver. A single tenant starter does not need a tenancy service.

- [ ] Design it (spec): `/architect Multi Tenant Authorization`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-009 Authorization** (the part this scope covers)

- Multi tenant authorization.

The rest of FR-009 is in [024](./024-authorization.md).

**Version 1.0 acceptance criteria**

- Criterion 8: Authentication and authorization work.

**Milestones**

- M2 (Framework Beta): Authorization.

**Packages**

- `packages/authorization`
