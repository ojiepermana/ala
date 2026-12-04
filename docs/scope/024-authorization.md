# 024 - Authorization · needs a decision

[Scope index](./index.md) · Phase: M2

Decide what a signed in user may do: roles and permissions, gates for simple checks, and policies tied to a resource.

**Done when:** roles and permissions can be assigned and checked; a gate or a policy can protect a route or a single record; a denied action returns the standard forbidden error; the reference app protects its employee actions with policies.

- [ ] Design it (spec): `/architect Authorization`

**PRD:** FR-009 (roles, permissions, policies, gates, resource authorization) · V1 criterion 8 · package `authorization`
