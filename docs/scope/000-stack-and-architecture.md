# 000 - Stack and Architecture

[Scope index](./index.md) · Phase: Foundation · spec [0001](../specs/0001-stack-and-architecture/index.md) · code `packages/ala-js`, `packages/create-ala`, `scripts/outside-view.ts`

Decide how the workspace is laid out and how packages, adapters, integrations, and templates relate, then scaffold an empty workspace that runs. Every later scope builds on this structure.

**Done when:** the decision covers the workspace layout, package responsibilities, public APIs, dependencies, contracts, tests, compatibility, and ADRs; the empty workspace installs, builds, and passes one test. Distinguish internal responsibility folders from published npm packages so zero dependency core capabilities expose clean subpath exports (such as `ala-js/http`, `ala-js/routing`, `ala-js/testing`) instead of forcing dozens of separate core installs, while optional vendor adapters and integrations stay isolated. Use the [employee quickstart](../quickstart.md) to identify what the default API app needs, and apply the [design guide](../js-bun-idioms.md) before introducing new packages. Before more documents depend on them, confirm that the npm names the docs assume are free: the package behind `ala-js/...` subpath imports and the `create-*` initializer that `bun create` runs.

- [x] Decide the stack (spec): `/architect Stack and Architecture`
- [x] Scaffold from the decision: `/develop Stack and Architecture`
- [x] Verify it: `/check verify Stack and Architecture`
- [x] Test it: `/test Stack and Architecture`
- [x] Review it (fresh model): `/check review Stack and Architecture`
- [x] Document it: `/document Stack and Architecture`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Product overview**

Ala is a modern application framework built on Bun and TypeScript, inspired by Laravel's developer experience and application architecture. Ala provides a complete ecosystem for building enterprise applications, ERP systems, SaaS platforms, APIs, and distributed backend services. The framework adopts familiar Laravel concepts while implementing them using native TypeScript and Bun idioms.

**Product frame**

- Runtime: Bun 1.4+
- Language: TypeScript
- Architecture: Modular Monolith First
- Product type: Full stack Application Framework
- Primary interface: API First

**Product principles**

1. Familiar Developer Experience.
2. Native TypeScript Implementation.
3. Modular Architecture.
4. Database Independence.
5. API First.
6. Explicit Dependency Injection.
7. Adapter Based Infrastructure.
8. Production Ready Defaults.
9. Modular Monolith First.
10. Microservices Ready.

**Product goals**

- Reduce repetitive backend development.
- Standardize application architecture.
- Provide consistent developer tooling.
- Support enterprise application requirements.
- Provide first class TypeScript support.
- Make infrastructure replaceable.
- Support gradual application decomposition.
- Integrate with Angular and other frontend frameworks through OpenAPI.

**Non goals**

- Reimplementing PHP Laravel internally.
- Building a mandatory ORM.
- Requiring Blade or server side templates.
- Replacing Bun runtime.
- Requiring Elysia throughout the application.
- Forcing microservices from the beginning.
- Requiring a specific frontend framework.

**Technology named in the requirements**

| Component | Technology |
|---|---|
| Runtime | Bun |
| Language | TypeScript |
| Package Manager | Bun |
| Workspace | Bun Workspaces |
| HTTP Engine | Elysia Adapter |
| Dependency Injection | Ala Container |
| Database Drivers | Bun.SQL and external adapters |
| Query Builder | Optional Kysely integration |
| Validation | Runtime Schema Abstraction |
| API Documentation | OpenAPI |
| Frontend SDK | `@hey-api/openapi-ts` |
| Testing | Bun Test |
| Queue | Redis / NATS |
| Cache | Memory / Redis |
| Storage | Local / S3 |
| Observability | OpenTelemetry |

**Framework layers, from the developer down to the runtime**

- Developer Experience
- Application Layer
- Framework Core
- Infrastructure Adapter Layer
- Bun Runtime

**Dependency rules**

- Core must not depend on Elysia.
- Domain must not depend on HTTP.
- Application must not depend on database implementations.
- Infrastructure implements application/domain contracts.
- Modules communicate through explicit public contracts.
- No circular module dependencies.
- All external integrations must be replaceable.

**Default application architecture**

- Modular Monolith with Domain, Application, Infrastructure, and Presentation boundaries.
- Support Laravel familiar conventions such as Controllers, Services, Requests, Models, Policies, Providers, and Resources.

**Package architecture**

```text
packages/
  core/
  container/
  contracts/
  foundation/
  config/
  support/
  cli/
  http/
  routing/
  middleware/
  validation/
  controller/
  resources/
  database/
  migration/
  query-builder/
  auth/
  authorization/
  session/
  events/
  queue/
  scheduler/
  cache/
  storage/
  mail/
  notifications/
  testing/
  logging/
  telemetry/
  openapi/

adapters/
  elysia/
  postgres/
  mysql/
  sqlite/
  redis/
  nats/
  s3/
  smtp/

integrations/
  angular/
  openapi-ts/
  mcp/

templates/
  api/
  web/
  fullstack/
```

**Engineering governance**

- Every major architectural decision must have an Architecture Decision Record (ADR).
- Every new package must define:
  - Responsibility.
  - Public API.
  - Dependencies.
  - Contracts.
  - Testing requirements.
  - Compatibility policy.
- Every new adapter must have conformance tests against its corresponding contract.
- Breaking changes require migration documentation.

**Milestones**

- M0 (Architecture and RFC): Monorepo setup, architecture decision records, package conventions, dependency rules, API design, DI prototype, module system prototype.
