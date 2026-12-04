# 030 - HTTP Protection · needs a decision

[Scope index](./index.md) · Phase: M2

The safety defaults every public API needs at its front door.

**Done when:** cross origin rules, rate limits, and request size limits can be configured and are on by default with safe values; a request over a limit gets the standard error; protection against cross site request forgery covers routes that use sessions; each protection has a test that tries to get past it.

- [ ] Design it (spec): `/architect HTTP Protection`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Non functional requirements: Security** (the part this scope covers)

- CSRF protection where applicable.
- CORS.
- Rate limiting.
- Request size limits.

Every item on the security list is tested again in [037](./037-security-hardening-and-audit-logging.md).

**Product principles** (the part this scope covers)

- Production Ready Defaults.

The requirements name no milestone for this. It sits in M2, after the authentication scopes it guards.
