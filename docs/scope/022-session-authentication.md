# 022 - Session Authentication · needs a decision

[Scope index](./index.md) · Phase: M2

Sessions kept on the server and a guard that uses them, for apps where people sign in through a browser.

**Done when:** sign in creates a session and rotates its ID; sign out destroys it and expired sessions are rejected. Memory and SQL (`Bun.SQL`) session stores work out of the box without requiring Redis, the store remains replaceable, and Web Crypto signed cookies have safe defaults. Cookies are read and written with `Bun.CookieMap` built from the standard `Request` headers, not the `BunRequest` only `cookies` property, so they also work in a portless test. Bun does not sign cookies, so signing uses the shared signer from [005](./005-configuration.md). A handler can return a standard `Response` without losing the session cookie; API routes that do not use sessions neither create a session nor access its store.

- [ ] Design it (spec): `/architect Session Authentication`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-008 Authentication** (the part this scope covers)

- Session authentication.

**Non functional requirements: Security** (the part this scope covers)

- Session protection.

CSRF protection is in [030](./030-http-protection.md).

**Version 1.0 acceptance criteria**

- Criterion 8: Authentication and authorization work.

**Milestones**

- M2 (Framework Beta): Authentication.

**Packages**

- `packages/session`
- `packages/auth`
