# 022 - Session Authentication · needs a decision

[Scope index](./index.md) · Phase: M2

Sessions kept on the server and a guard that uses them, for apps where people sign in through a browser.

**Done when:** sign in creates a session and sign out destroys it; the session id changes on sign in; session storage sits behind a contract and can be replaced; cookies ship with safe defaults; an expired session is rejected.

- [ ] Design it (spec): `/architect Session Authentication`

**PRD:** FR-008 (session authentication) · section 10 (session protection) · package `session`
