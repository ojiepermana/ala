# 021 - Token Authentication · needs a decision

[Scope index](./index.md) · Phase: M2

Stateless sign in for APIs: signed access tokens with refresh, and API tokens that a user can create and revoke.

**Done when:** sign in returns an access token and a refresh token; expired or tampered tokens are rejected, and refresh rotates the pair and invalidates the old refresh token. An API token can be issued, limited, used and revoked. The token guard works on a standard `Request` without requiring session middleware; concurrent bearer requests keep separate identities.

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
