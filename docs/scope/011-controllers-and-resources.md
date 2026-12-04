# 011 - Controllers and Resources · needs a decision

[Scope index](./index.md) · Phase: M1

Controllers that receive their dependencies and the request, and resources that shape what goes back out.

**Done when:** a controller gets its services by constructor injection and the current request by injection; every response goes through one response abstraction; a resource turns a domain object into a stable JSON shape, for one item or a list; the reference app endpoints use both.

- [ ] Design it (spec): `/architect Controllers and Resources`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-005 Controllers** (the part this scope covers)

- Constructor injection.
- Request injection.
- Response abstraction.
- Resource serialization.

Exception handling is in [013](./013-error-handling.md).

**Default application architecture** (the part this scope covers)

- Support Laravel familiar conventions such as Controllers, Services, Requests, Models, Policies, Providers, and Resources.

**Non functional requirements: Performance** (the part this scope covers)

- Efficient serialization.

**Milestones**

- M1 (Framework Alpha): Controllers.

**Packages**

- `packages/controller`
- `packages/resources`
