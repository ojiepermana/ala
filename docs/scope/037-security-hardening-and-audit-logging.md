# 037 - Security Hardening and Audit Logging · needs a decision

[Scope index](./index.md) · Phase: M3

Close out the security list in the PRD, and keep a trustworthy record of who did what.

**Done when:** sign in, permission changes, and other sensitive actions write audit records that normal code paths cannot change; every item on the PRD security list has an automated test that tries to break it; no known critical finding is left open.

- [ ] Design it (spec): `/architect Security Hardening and Audit Logging`

**PRD:** section 10 (Security) · milestone M3 (security testing) · V1 criterion 16
