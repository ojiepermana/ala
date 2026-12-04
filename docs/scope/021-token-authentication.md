# 021 - Token Authentication · needs a decision

[Scope index](./index.md) · Phase: M2

Stateless sign in for APIs: signed access tokens with refresh, and API tokens that a user can create and revoke.

**Done when:** sign in returns an access token and a refresh token; an expired or tampered token is rejected; a refresh issues a new pair and the old refresh token stops working; an API token can be created, limited in what it may do, used, and revoked.

- [ ] Design it (spec): `/architect Token Authentication`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-008 Authentication** (the part this scope covers)

- JWT authentication.
- API tokens.
- Refresh tokens.

**Frontend integration** (the part this scope covers)

- Authentication integration.

**Version 1.0 acceptance criteria**

- Criterion 8: Authentication and authorization work.

**Milestones**

- M2 (Framework Beta): Authentication.

**Packages**

- `packages/auth`
