# 011 - Controllers and Resources · needs a decision

[Scope index](./index.md) · Phase: M1

Offer controllers for related actions and resources for shaping public data. A plain function remains a supported endpoint, not a shortcut around validation or middleware.

**Done when:** a reference controller receives services by constructor and the current Web `Request` or typed request context by injection. A resource maps one record, a list, or a standardized pagination result to public JSON without exposing internal fields. A controller and a plain function both use the same schema and middleware path. Both return plain data by default, so the response schema from [012](./012-validation.md) applies, and both can return a standard `Response` for a stream, Server Sent Events, or a file; neither needs a base class.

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
