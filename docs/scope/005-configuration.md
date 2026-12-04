# 005 - Configuration · needs a decision

[Scope index](./index.md) · Phase: M1

Load settings and environment values once at startup and hand them to the rest of the app in typed form, with secrets kept out of code.

**Done when:** config files and environment values load per environment; a missing or invalid required value stops startup with a clear message; code reads typed config through the container; secrets never appear in logs or error output.

- [ ] Design it (spec): `/architect Configuration`

**PRD:** FR-001 (configuration loading, environment management) · section 10 (secret management) · package `config`
