# 023 - OAuth2 and OIDC · needs a decision

[Scope index](./index.md) · Phase: M2

Let people sign in through an external identity provider using the standard flows.

**Done when:** a user signs in to the reference app through one external provider and lands on a local account; forged or replayed callbacks are rejected; adding another provider takes config and a small adapter.

- [ ] Design it (spec): `/architect OAuth2 and OIDC`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-008 Authentication** (the part this scope covers)

- OAuth2/OIDC integration.

**Dependency rules** (the part this scope covers)

- All external integrations must be replaceable.

**Version 1.0 acceptance criteria**

- Criterion 8: Authentication and authorization work.

**Milestones**

- M2 (Framework Beta): Authentication.

**Packages**

- `packages/auth`
