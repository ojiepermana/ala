# 033 - OpenAPI · needs a decision

[Scope index](./index.md) · Phase: M2

Produce the API description straight from the routes and schemas already written, so the docs and the client code never drift from the real API.

**Done when:** extend the employee contract proof from [012](./012-validation.md) to every route. Generate request, public response, standardized pagination, Server Sent Events (`text/event-stream`), and error schemas, plus API versions and authentication requirements, straight from the Standard Schema route declarations without a second set of DTOs. Two runs produce identical output, a docs page serves it, and the document feeds the client generator without exposing private record fields.

- [ ] Design it (spec): `/architect OpenAPI`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-015 OpenAPI**

- Automatic specification generation.
- API versioning.
- Request and response schemas.
- Authentication definitions.
- Error response schemas.
- Documentation interface.
- SDK generation.

SDK generation itself is built in [035](./035-frontend-sdk-and-angular-integration.md). This scope makes the output ready for it.

**FR-006 Validation** (the part this scope covers)

- OpenAPI compatibility.

**FR-004 Routing** (the part this scope covers)

- API versioning.

**Product principles** (the part this scope covers)

- API First.

**Product goals** (the part this scope covers)

- Integrate with Angular and other frontend frameworks through OpenAPI.

**Technology named in the requirements**

- API Documentation: OpenAPI

**Version 1.0 acceptance criteria**

- Criterion 11: OpenAPI generation is consistent.

**Milestones**

- M2 (Framework Beta): OpenAPI.

**Packages**

- `packages/openapi`
