# 035 - Frontend SDK and Angular Integration · needs a decision

[Scope index](./index.md) · Phase: M3

Turn the OpenAPI document into a typed client, and make that client feel at home in an Angular app that lives in its own project.

**Done when:** the generated TypeScript client calls the reference app without importing Bun server code, Angular or handwritten copies of DTOs. The early employee fixture still fails type checking when a used field is renamed and the client regenerated. In a separate Angular project, generated services sign in, call the API and handle the same standard errors. Angular remains the first official integration, not a dependency of the plain client.

- [ ] Design it (spec): `/architect Frontend SDK and Angular Integration`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Frontend integration**

- Angular is the first official frontend integration.
- Expected workflow: Ala Backend → OpenAPI → TypeScript SDK → Angular Application.
- The frontend must remain a separate project.
- Support:
  - Generated API clients.
  - Shared DTO contracts.
  - API versioning.
  - Authentication integration.
  - Standardized API errors.
  - Angular service integration.
- Other frontend technologies must remain compatible.

**FR-015 OpenAPI** (the part this scope covers)

- SDK generation.

The rest of FR-015 is in [033](./033-openapi.md).

**Product goals** (the part this scope covers)

- Integrate with Angular and other frontend frameworks through OpenAPI.

**Non goals** (the part this scope covers)

- Requiring a specific frontend framework.

**Technology named in the requirements**

- Frontend SDK: `@hey-api/openapi-ts`

**Version 1.0 acceptance criteria**

- Criterion 12: Angular SDK generation works.

**Milestones**

- M3 (Release Candidate): Angular SDK.

**Packages**

- `integrations/openapi-ts`
- `integrations/angular`
