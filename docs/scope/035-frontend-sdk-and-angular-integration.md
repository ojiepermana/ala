# 035 - Frontend SDK and Angular Integration · needs a decision

[Scope index](./index.md) · Phase: M3

Turn the OpenAPI document into a typed client, and make that client feel at home in an Angular app that lives in its own project.

**Done when:** a typed client is generated from the reference app's OpenAPI document; an Angular app calls the reference app through generated services, signs in, and handles the standard errors; after an API change, generating again surfaces the change as a type error in the frontend; the plain client also works without Angular.

- [ ] Design it (spec): `/architect Frontend SDK and Angular Integration`

**PRD:** section 9 · FR-015 (SDK generation) · V1 criterion 12 · integrations `openapi-ts`, `angular`
