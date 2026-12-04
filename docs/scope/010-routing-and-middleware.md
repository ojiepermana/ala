# 010 - Routing and Middleware · needs a decision

[Scope index](./index.md) · Phase: M1

Declare routes the way a Laravel developer expects, and run every request through a middleware pipeline.

**Done when:** routes support all HTTP methods, names, groups, prefixes, parameters, resource routes, and API versions; middleware runs globally, per group, and per route in a predictable order; `route:list` prints every registered route; the reference app defines its routes this way.

- [ ] Design it (spec): `/architect Routing and Middleware`

**PRD:** FR-004 · section 7 · packages `routing`, `middleware`
