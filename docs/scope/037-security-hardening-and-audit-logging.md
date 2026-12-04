# 037 - Security Hardening and Audit Logging · needs a decision

[Scope index](./index.md) · Phase: M3

Close out the security list in the requirements below, and keep a trustworthy record of who did what.

**Done when:** sign in, permission changes and other sensitive actions produce audit records normal code paths cannot change. Overlapping requests produce records for the correct actor and tenant without recording credentials. Every security requirement below has an automated test and no known critical finding remains. The minimal API path gets the same applicable protections as a controller.

- [ ] Design it (spec): `/architect Security Hardening and Audit Logging`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Non functional requirements: Security**

- SQL parameterization.
- Secure password hashing.
- Session protection.
- CSRF protection where applicable.
- CORS.
- Rate limiting.
- Request size limits.
- File validation.
- Secret management.
- Audit logging.

Most items are built by an earlier scope, and this scope tests all of them: SQL parameterization in [016](./016-database-connections-and-transactions.md), secure password hashing in [020](./020-authentication-core.md), session protection in [022](./022-session-authentication.md), CSRF protection, CORS, rate limiting, and request size limits in [030](./030-http-protection.md), file validation in [029](./029-storage.md), secret management in [005](./005-configuration.md). Audit logging is built here.

**Version 1.0 acceptance criteria**

- Criterion 16: Security requirements pass.

**Milestones**

- M3 (Release Candidate): Security testing.
