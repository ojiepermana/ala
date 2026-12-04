# 012 - Validation · needs a decision

[Scope index](./index.md) · Phase: M1

Validate input at runtime through one schema abstraction, and give handlers data that is already typed.

**Done when:** a request schema rejects bad input with one consistent error shape and passes typed data to the handler; schemas can be reused and custom rules can be added; every schema can be described in a form the OpenAPI scope can read later.

- [ ] Design it (spec): `/architect Validation`

**PRD:** FR-006 · package `validation`
