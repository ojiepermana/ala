# 009 - HTTP Kernel and Engine Adapter · needs a decision

[Scope index](./index.md) · Phase: M1

The framework's own request and response abstraction, with the HTTP engine behind a contract so it can be replaced. The first adapter is for the engine the PRD names.

**Done when:** a request travels through the kernel to a handler and back while the core imports nothing from the engine; the adapter passes the HTTP engine conformance tests, and a second minimal engine passes them too; every request gets a correlation id that shows up in its log lines; responses can be streamed.

- [ ] Design it (spec): `/architect HTTP Kernel and Engine Adapter`

**PRD:** section 4.2 · section 10 (Performance) · V1 criterion 5 · package `http`, adapter `elysia`
