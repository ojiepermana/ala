# 030 - HTTP Protection · needs a decision

[Scope index](./index.md) · Phase: M2

The safety defaults every public API needs at its front door.

**Done when:** cross origin rules, rate limits, and request size limits can be configured and are on by default with safe values; a request over a limit gets the standard error; protection against cross site request forgery covers routes that use sessions; each protection has a test that tries to get past it.

- [ ] Design it (spec): `/architect HTTP Protection`

**PRD:** section 10 (Security: CSRF, CORS, rate limiting, request size limits)
