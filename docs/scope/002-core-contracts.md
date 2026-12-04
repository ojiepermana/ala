# 002 - Core Contracts · needs a decision

[Scope index](./index.md) · Phase: Foundation

The framework's version of a data model: the contracts between the core and everything replaceable (application, container, provider, module, HTTP engine), plus the pattern each adapter uses to prove it honors its contract. This is the most expensive thing to redo later.

**Done when:** the first contracts are exported from `contracts` and depend on no adapter; one sample adapter passes a conformance test written against its contract; later scopes can add their own contracts the same way.

- [ ] Design it (spec): `/architect Core Contracts`

**PRD:** sections 4.1, 4.2, and 13 · packages `core`, `contracts`, `support`
