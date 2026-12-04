# 033 - OpenAPI · needs a decision

[Scope index](./index.md) · Phase: M2

Produce the API description straight from the routes and schemas already written, so the docs and the client code never drift from the real API.

**Done when:** the generated document covers every route with its request and response schemas, its API version, its authentication needs, and the standard error shapes; generating twice from the same code gives the same output; a documentation page serves it; the output is ready to feed a client generator.

- [ ] Design it (spec): `/architect OpenAPI`

**PRD:** FR-015 · V1 criterion 11 · package `openapi`
