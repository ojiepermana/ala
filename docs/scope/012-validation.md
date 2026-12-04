# 012 - Validation · needs a decision

[Scope index](./index.md) · Phase: M1

Validate input at runtime through one schema abstraction, and give handlers data that is already typed.

**Done when:** a request schema rejects bad input with one consistent error shape and passes typed data to the handler; schemas can be reused and custom rules can be added; every schema can be described in a form the OpenAPI scope can read later.

- [ ] Design it (spec): `/architect Validation`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-006 Validation**

- Runtime validation.
- Typed validated data.
- Reusable schemas.
- Custom validation rules.
- Consistent validation errors.
- OpenAPI compatibility.

The shared error shape is in [013](./013-error-handling.md). The API description is in [033](./033-openapi.md).

**Technology named in the requirements**

- Validation: Runtime Schema Abstraction

**Milestones**

- M1 (Framework Alpha): Validation.

**Packages**

- `packages/validation`
