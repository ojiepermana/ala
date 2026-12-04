# 012 - Validation · needs a decision

[Scope index](./index.md) · Phase: M1

Validate input at runtime through a Standard Schema compatible abstraction, and give handlers data that is already typed.

**Done when:** reusable runtime schemas (accepting `@standard-schema/spec` validators such as Zod, Valibot, or ArkType alongside JSON Schema extraction) infer validated data for handlers and reject bad input with the standard error shape. Declare the employee POST input and public response once each in a reusable `FormRequest` style route schema; before settling the API, generate OpenAPI and a framework agnostic TypeScript client, change a used response field, regenerate, and observe a type error in the unchanged consumer. Custom rules still run when they cannot be expressed in OpenAPI; document that limit rather than inventing a schema guarantee. A handler that returns data has it type checked against the declared response schema, and a field the schema does not list never reaches the client. A handler that returns a raw `Response` skips that check, and the docs say so.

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
