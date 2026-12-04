# 010 - Routing and Middleware · needs a decision

[Scope index](./index.md) · Phase: M1

Declare routes the way a Laravel developer expects, and run every request through a middleware pipeline.

**Done when:** routes support all HTTP methods, names, groups, prefixes, parameters, resource routes, and API versions; middleware runs globally, per group, and per route in a predictable order; `route:list` prints every registered route; the reference app defines its routes this way.

- [ ] Design it (spec): `/architect Routing and Middleware`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-004 Routing**

- HTTP methods.
- Named routes.
- Route groups.
- Prefix.
- Middleware.
- Resource routes.
- Route parameters.
- Route model binding.
- API versioning.

Route model binding is finished in [018](./018-query-builder-and-repositories.md), once records exist. API versioning is described for clients in [033](./033-openapi.md).

**FR-016 CLI** (the part this scope covers)

- Route inspection.

**Expected commands**

```bash
ala route:list
```

**Milestones**

- M1 (Framework Alpha): Routing, middleware.

**Packages**

- `packages/routing`
- `packages/middleware`
