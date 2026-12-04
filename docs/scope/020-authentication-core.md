# 020 - Authentication Core · needs a decision

[Scope index](./index.md) · Phase: M2

The base of sign in: guards that decide who the caller is, a way to look up users, and safe password hashing.

**Done when:** a guard contract exists and one guard works end to end in the reference app (register, sign in, reach a protected route, get rejected without credentials); passwords are stored only as strong hashes; more than one guard can be configured side by side.

- [ ] Design it (spec): `/architect Authentication Core`

**PRD:** FR-008 (guards, password hashing, multi guard support) · V1 criterion 8 · package `auth`
