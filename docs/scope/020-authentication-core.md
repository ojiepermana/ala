# 020 - Authentication Core · needs a decision

[Scope index](./index.md) · Phase: M2

The base of sign in: guards that decide who the caller is, a way to look up users, and safe password hashing. The generated, app owned flows built on top of this (registration, sign in, password reset, email verification) are in [043](./043-authentication-starter.md).

**Done when:** one guard supports registration, sign in and a protected reference route; a caller without credentials is rejected. Password handling uses Bun's password hashing and verification rather than a new hash format. Multiple guards can coexist; the resolved identity belongs to this request, not the guard singleton.

- [ ] Design it (spec): `/architect Authentication Core`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-008 Authentication** (the part this scope covers)

- Guards.
- Password hashing.
- Multi guard support.

JWT authentication, API tokens, and refresh tokens are in [021](./021-token-authentication.md). Session authentication is in [022](./022-session-authentication.md). OAuth2/OIDC integration is in [023](./023-oauth2-and-oidc.md).

**Non functional requirements: Security** (the part this scope covers)

- Secure password hashing.

**Version 1.0 acceptance criteria**

- Criterion 8: Authentication and authorization work.

**Milestones**

- M2 (Framework Beta): Authentication.

**Packages**

- `packages/auth`
