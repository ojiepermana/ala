# 021 - Token Authentication · needs a decision

[Scope index](./index.md) · Phase: M2

Stateless sign in for APIs: signed access tokens with refresh, and API tokens that a user can create and revoke.

**Done when:** sign in returns an access token and a refresh token; an expired or tampered token is rejected; a refresh issues a new pair and the old refresh token stops working; an API token can be created, limited in what it may do, used, and revoked.

- [ ] Design it (spec): `/architect Token Authentication`

**PRD:** FR-008 (JWT authentication, refresh tokens, API tokens)
