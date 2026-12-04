# 010 - Routing and Middleware · needs a decision

[Scope index](./index.md) · Phase: M1

Declare routes with imported functions or controllers. Keep Laravel's useful route names and groups without requiring annotations or automatic class discovery.

**Done when:** reference routes support HTTP methods, names, groups, prefixes, parameters, resource routes and API versions; `route:list` shows them. Global, group and route middleware run in a predictable order for plain `async` handlers and controllers alike. An ordinary route parameter does not trigger a database lookup. Route parameters reach a handler the same way in a portless test and on a live server, following the matching decision in [009](./009-http-kernel-and-engine-adapter.md).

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
