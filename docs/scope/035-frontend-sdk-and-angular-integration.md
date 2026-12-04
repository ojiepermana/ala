# 035 - Frontend SDK and Angular Integration · needs a decision

[Scope index](./index.md) · Phase: M3

Turn the OpenAPI document into a typed client, and make that client feel at home in an Angular app that lives in its own project.

**Done when:** a typed client is generated from the reference app's OpenAPI document; an Angular app calls the reference app through generated services, signs in, and handles the standard errors; after an API change, generating again surfaces the change as a type error in the frontend; the plain client also works without Angular.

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
