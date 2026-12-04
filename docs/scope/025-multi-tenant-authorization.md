# 025 - Multi Tenant Authorization · needs a decision

[Scope index](./index.md) · Phase: M2

Keep each tenant's users and data apart, so one app can serve many organizations safely.

**Done when:** every request resolves to a tenant; roles and permissions are scoped to a tenant; a user of one tenant cannot read or change another tenant's records, proven by tests that try.

- [ ] Design it (spec): `/architect Multi Tenant Authorization`

**PRD:** FR-009 (multi tenant authorization)
