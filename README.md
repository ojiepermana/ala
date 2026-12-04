# Ala

**Laravel-inspired developer experience, native Bun and TypeScript architecture.**

> **Status: planning.** Nothing is published or installable yet. This README describes Ala as its product requirements define it (`BUN-PRD-001`, version 0.1.0, draft). The work is split into numbered scopes, and the [scope index](./docs/scope/index.md) shows where each one stands.

Ala is a modern application framework built on Bun and TypeScript, inspired by Laravel's developer experience and application architecture.

Ala provides a complete ecosystem for building enterprise applications, ERP systems, SaaS platforms, APIs, and distributed backend services.

The framework adopts familiar Laravel concepts while implementing them using native TypeScript and Bun idioms.

- **Runtime:** Bun 1.4+
- **Language:** TypeScript
- **Architecture:** Modular monolith first
- **Product type:** Full-stack application framework
- **Primary interface:** API first

## Contents

- [Goals](#goals)
- [Principles](#principles)
- [Features](#features)
- [Developer experience](#developer-experience)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [Frontend integration](#frontend-integration)
- [Non-functional requirements](#non-functional-requirements)
- [Roadmap](#roadmap)
- [Version 1.0 acceptance criteria](#version-10-acceptance-criteria)
- [Engineering governance](#engineering-governance)
- [Success metrics](#success-metrics)
- [Implementation strategy](#implementation-strategy)
- [Repository](#repository)

## Goals

- Reduce repetitive backend development.
- Standardize application architecture.
- Provide consistent developer tooling.
- Support enterprise application requirements.
- Provide first-class TypeScript support.
- Make infrastructure replaceable.
- Support gradual application decomposition.
- Integrate with Angular and other frontend frameworks through OpenAPI.

### Non-goals

Ala leaves these out on purpose:

- Reimplementing PHP Laravel internally.
- Building a mandatory ORM.
- Requiring Blade or server-side templates.
- Replacing Bun runtime.
- Requiring Elysia throughout the application.
- Forcing microservices from the beginning.
- Requiring a specific frontend framework.

## Principles

1. Familiar Developer Experience.
2. Native TypeScript Implementation.
3. Modular Architecture.
4. Database Independence.
5. API First.
6. Explicit Dependency Injection.
7. Adapter-Based Infrastructure.
8. Production-Ready Defaults.
9. Modular Monolith First.
10. Microservices Ready.

## Features

Version 1.0 covers seventeen functional areas. The Scope column links to the build plan for each area, where its requirements are listed in full.

| ID | Area | What it covers | Scope |
|---|---|---|---|
| FR-001 | Application Bootstrap | Application initialization, configuration loading, environment management, provider registration, module discovery, lifecycle management, graceful shutdown | [005](./docs/scope/005-configuration.md), [007](./docs/scope/007-application-lifecycle-and-providers.md), [008](./docs/scope/008-module-system.md) |
| FR-002 | Dependency Injection | Singleton, transient, scoped, constructor injection, interface binding, factory binding, circular dependency detection, lifecycle hooks | [004](./docs/scope/004-container.md) |
| FR-003 | Service Providers | Register application services, register infrastructure adapters, bootstrap services, manage provider dependencies, support application lifecycle | [007](./docs/scope/007-application-lifecycle-and-providers.md) |
| FR-004 | Routing | HTTP methods, named routes, route groups, prefix, middleware, resource routes, route parameters, route model binding, API versioning | [010](./docs/scope/010-routing-and-middleware.md), [018](./docs/scope/018-query-builder-and-repositories.md) |
| FR-005 | Controllers | Constructor injection, request injection, response abstraction, exception handling, resource serialization | [011](./docs/scope/011-controllers-and-resources.md), [013](./docs/scope/013-error-handling.md) |
| FR-006 | Validation | Runtime validation, typed validated data, reusable schemas, custom validation rules, consistent validation errors, OpenAPI compatibility | [012](./docs/scope/012-validation.md), [013](./docs/scope/013-error-handling.md) |
| FR-007 | Database | Database connection management, PostgreSQL, MySQL, SQLite, native SQL, query builder, repository support, transaction management, connection pooling, migration, seeder, soft delete, multiple connections | [016](./docs/scope/016-database-connections-and-transactions.md), [017](./docs/scope/017-migrations-and-seeders.md), [018](./docs/scope/018-query-builder-and-repositories.md), [019](./docs/scope/019-database-drivers.md) |
| FR-008 | Authentication | Session authentication, JWT authentication, API tokens, OAuth2/OIDC integration, guards, password hashing, refresh tokens, multi-guard support | [020](./docs/scope/020-authentication-core.md), [021](./docs/scope/021-token-authentication.md), [022](./docs/scope/022-session-authentication.md), [023](./docs/scope/023-oauth2-and-oidc.md) |
| FR-009 | Authorization | Roles, permissions, policies, gates, resource authorization, multi-tenant authorization | [024](./docs/scope/024-authorization.md), [025](./docs/scope/025-multi-tenant-authorization.md) |
| FR-010 | Events and Queue | Event dispatching, event listeners, synchronous and asynchronous execution, job dispatch, queue workers, retry and backoff, failed jobs, delayed jobs, graceful worker shutdown | [026](./docs/scope/026-events.md), [027](./docs/scope/027-queue.md) |
| FR-011 | Cache | Memory cache, Redis cache, TTL, tags where supported, cache invalidation, atomic operations where supported | [028](./docs/scope/028-cache.md) |
| FR-012 | Storage | Local storage, S3-compatible storage, file upload, file validation, streaming, temporary URLs where supported | [029](./docs/scope/029-storage.md) |
| FR-013 | Scheduler | Scheduled commands, cron expressions, overlap prevention, distributed execution controls, task logging | [031](./docs/scope/031-scheduler.md) |
| FR-014 | Mail and Notifications | SMTP adapter, mail templates, notification channels, queue integration, delivery status and failure handling | [032](./docs/scope/032-mail-and-notifications.md) |
| FR-015 | OpenAPI | Automatic specification generation, API versioning, request and response schemas, authentication definitions, error response schemas, documentation interface, SDK generation | [033](./docs/scope/033-openapi.md), [035](./docs/scope/035-frontend-sdk-and-angular-integration.md) |
| FR-016 | CLI | Project scaffolding, code generators, database commands, route inspection, queue commands, scheduler commands, testing commands, build and optimization commands | [014](./docs/scope/014-cli.md), [015](./docs/scope/015-scaffolding-and-generators.md) |
| FR-017 | Testing | Unit testing, integration testing, feature testing, HTTP testing, database testing, factories and seeders, mocking, queue and event fakes, contract testing | [034](./docs/scope/034-testing-utilities.md) |

## Developer experience

Ala must provide Laravel-familiar conventions, so the command line should feel like home to a Laravel developer.

The planned commands:

```bash
ala new my-app
ala serve
ala build

ala make:module employee
ala make:controller EmployeeController
ala make:service EmployeeService
ala make:model Employee
ala make:migration create_employees

ala migrate
ala migrate:rollback
ala route:list

ala queue:work
ala schedule:run
ala test
```

The CLI must support consistent help, validation, exit codes, and readable output. The command line is planned in [014 CLI](./docs/scope/014-cli.md) and [015 Scaffolding and Generators](./docs/scope/015-scaffolding-and-generators.md).

## Architecture

Ala is modular monolith first and microservices ready. You start with one deployable application made of modules with real boundaries, and you can split a module out into its own service later.

### Framework layers

From the developer down to the runtime:

1. Developer Experience
2. Application Layer
3. Framework Core
4. Infrastructure Adapter Layer
5. Bun Runtime

### Dependency rules

- Core must not depend on Elysia.
- Domain must not depend on HTTP.
- Application must not depend on database implementations.
- Infrastructure implements application/domain contracts.
- Modules communicate through explicit public contracts.
- No circular module dependencies.
- All external integrations must be replaceable.

Automatic checks for these rules are planned in [001 Coding Standards and Tooling](./docs/scope/001-coding-standards-and-tooling.md), and the contracts they rely on in [002 Core Contracts](./docs/scope/002-core-contracts.md).

### Default application architecture

The default is a Modular Monolith with Domain, Application, Infrastructure, and Presentation boundaries.

It supports Laravel-familiar conventions such as Controllers, Services, Requests, Models, Policies, Providers, and Resources.

### Modules

Each business module should have independent boundaries.

```text
modules/
  employee/
    domain/
    application/
    infrastructure/
    presentation/
    routes.ts
    employee.provider.ts
    index.ts
```

Requirements:

- Explicit module registration.
- Module lifecycle.
- Public module API.
- Internal implementation isolation.
- Cross-module contracts.
- No direct access to another module's internal repositories.
- Module dependency validation.

The module system is planned in [008 Module System](./docs/scope/008-module-system.md).

### Packages

The framework ships as a workspace of small packages. Everything that talks to the outside world is an adapter behind a contract, so it can be replaced.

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

## Technology stack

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

## Frontend integration

Angular is the first official frontend integration. The expected workflow:

```text
Ala Backend → OpenAPI → TypeScript SDK → Angular Application
```

The frontend must remain a separate project. Ala supports it with:

- Generated API clients.
- Shared DTO contracts.
- API versioning.
- Authentication integration.
- Standardized API errors.
- Angular service integration.

Other frontend technologies must remain compatible. This is planned in [033 OpenAPI](./docs/scope/033-openapi.md) and [035 Frontend SDK and Angular Integration](./docs/scope/035-frontend-sdk-and-angular-integration.md).

## Non-functional requirements

| Area | Requirements | Scope |
|---|---|---|
| Performance | Minimal framework overhead, efficient request lifecycle, connection pooling, streaming support, efficient serialization, configurable concurrency | [009](./docs/scope/009-http-kernel-and-engine-adapter.md), [011](./docs/scope/011-controllers-and-resources.md), [016](./docs/scope/016-database-connections-and-transactions.md), [027](./docs/scope/027-queue.md), [029](./docs/scope/029-storage.md), [038](./docs/scope/038-performance-benchmarking.md) |
| Reliability | Graceful shutdown, database connection cleanup, queue worker recovery, consistent exception handling, safe migration execution | [007](./docs/scope/007-application-lifecycle-and-providers.md), [013](./docs/scope/013-error-handling.md), [016](./docs/scope/016-database-connections-and-transactions.md), [017](./docs/scope/017-migrations-and-seeders.md), [027](./docs/scope/027-queue.md) |
| Security | SQL parameterization, secure password hashing, session protection, CSRF protection where applicable, CORS, rate limiting, request size limits, file validation, secret management, audit logging | [005](./docs/scope/005-configuration.md), [016](./docs/scope/016-database-connections-and-transactions.md), [020](./docs/scope/020-authentication-core.md), [022](./docs/scope/022-session-authentication.md), [029](./docs/scope/029-storage.md), [030](./docs/scope/030-http-protection.md), [037](./docs/scope/037-security-hardening-and-audit-logging.md) |
| Maintainability | Strict TypeScript, explicit dependency boundaries, package-level tests, architecture documentation, semantic versioning, backward compatibility policy | [001](./docs/scope/001-coding-standards-and-tooling.md), [034](./docs/scope/034-testing-utilities.md), [040](./docs/scope/040-documentation.md), [042](./docs/scope/042-release-policy-and-version-1.md) |
| Observability | Structured logs, metrics, distributed tracing, request correlation IDs, health checks, readiness checks | [006](./docs/scope/006-logging.md), [009](./docs/scope/009-http-kernel-and-engine-adapter.md), [036](./docs/scope/036-observability.md) |

## Roadmap

Ala is built in five milestones.

| Milestone | Delivers | Scope |
|---|---|---|
| M0: Architecture and RFC | Monorepo setup, architecture decision records, package conventions, dependency rules, API design, DI prototype, module system prototype | [000](./docs/scope/000-stack-and-architecture.md) to [003](./docs/scope/003-walking-skeleton.md) |
| M1: Framework Alpha | Core, bootstrap, container, providers, configuration, CLI, routing, middleware, controllers, validation, error handling | [004](./docs/scope/004-container.md) to [015](./docs/scope/015-scaffolding-and-generators.md) |
| M2: Framework Beta | Database, migration, transactions, authentication, authorization, events, queue, cache, storage, OpenAPI | [016](./docs/scope/016-database-connections-and-transactions.md) to [033](./docs/scope/033-openapi.md) |
| M3: Release Candidate | Testing framework, Angular SDK, observability, security testing, performance benchmarking, production deployment, documentation | [034](./docs/scope/034-testing-utilities.md) to [040](./docs/scope/040-documentation.md) |
| M4: Version 1.0 | Stable APIs, compatibility guarantees, migration guides, official documentation, starter templates, release policy | [041](./docs/scope/041-starter-templates.md) to [042](./docs/scope/042-release-policy-and-version-1.md) |

### Scopes

Each milestone is split into numbered scopes. A scope is one file in [docs/scope](./docs/scope/index.md) that holds its intent, a done when line, its next step, and the requirements it covers. The number is the build order.

- **Foundation (M0):** [000 Stack and Architecture](./docs/scope/000-stack-and-architecture.md), [001 Coding Standards and Tooling](./docs/scope/001-coding-standards-and-tooling.md), [002 Core Contracts](./docs/scope/002-core-contracts.md)
- **Skeleton (M0):** [003 Walking Skeleton](./docs/scope/003-walking-skeleton.md)
- **M1 Framework Alpha:** [004 Container](./docs/scope/004-container.md), [005 Configuration](./docs/scope/005-configuration.md), [006 Logging](./docs/scope/006-logging.md), [007 Application Lifecycle and Providers](./docs/scope/007-application-lifecycle-and-providers.md), [008 Module System](./docs/scope/008-module-system.md), [009 HTTP Kernel and Engine Adapter](./docs/scope/009-http-kernel-and-engine-adapter.md), [010 Routing and Middleware](./docs/scope/010-routing-and-middleware.md), [011 Controllers and Resources](./docs/scope/011-controllers-and-resources.md), [012 Validation](./docs/scope/012-validation.md), [013 Error Handling](./docs/scope/013-error-handling.md), [014 CLI](./docs/scope/014-cli.md), [015 Scaffolding and Generators](./docs/scope/015-scaffolding-and-generators.md)
- **M2 Framework Beta:** [016 Database Connections and Transactions](./docs/scope/016-database-connections-and-transactions.md), [017 Migrations and Seeders](./docs/scope/017-migrations-and-seeders.md), [018 Query Builder and Repositories](./docs/scope/018-query-builder-and-repositories.md), [019 Database Drivers](./docs/scope/019-database-drivers.md), [020 Authentication Core](./docs/scope/020-authentication-core.md), [021 Token Authentication](./docs/scope/021-token-authentication.md), [022 Session Authentication](./docs/scope/022-session-authentication.md), [023 OAuth2 and OIDC](./docs/scope/023-oauth2-and-oidc.md), [024 Authorization](./docs/scope/024-authorization.md), [025 Multi Tenant Authorization](./docs/scope/025-multi-tenant-authorization.md), [026 Events](./docs/scope/026-events.md), [027 Queue](./docs/scope/027-queue.md), [028 Cache](./docs/scope/028-cache.md), [029 Storage](./docs/scope/029-storage.md), [030 HTTP Protection](./docs/scope/030-http-protection.md), [031 Scheduler](./docs/scope/031-scheduler.md), [032 Mail and Notifications](./docs/scope/032-mail-and-notifications.md), [033 OpenAPI](./docs/scope/033-openapi.md)
- **M3 Release Candidate:** [034 Testing Utilities](./docs/scope/034-testing-utilities.md), [035 Frontend SDK and Angular Integration](./docs/scope/035-frontend-sdk-and-angular-integration.md), [036 Observability](./docs/scope/036-observability.md), [037 Security Hardening and Audit Logging](./docs/scope/037-security-hardening-and-audit-logging.md), [038 Performance Benchmarking](./docs/scope/038-performance-benchmarking.md), [039 Reference Application and Deployment](./docs/scope/039-reference-application-and-deployment.md), [040 Documentation](./docs/scope/040-documentation.md)
- **M4 Version 1.0:** [041 Starter Templates](./docs/scope/041-starter-templates.md), [042 Release Policy and Version 1.0](./docs/scope/042-release-policy-and-version-1.md)

### How a scope is built

- **Build approach:** Tracer Bullet. One thin real thread through every layer comes first ([003 Walking Skeleton](./docs/scope/003-walking-skeleton.md)), and every later scope thickens one segment of it.
- **Workflow:** by default a scope is designed, built, verified, tested, reviewed, and documented before it counts as done.

### Not planned yet

- MCP integration (`integrations/mcp` is in the package list but has no requirement yet).
- Tooling for moving a module out into its own service.

Both are listed as deferred in the [scope index](./docs/scope/index.md).

## Version 1.0 acceptance criteria

The framework can be considered stable when:

1. New applications can be scaffolded through CLI. ([015](./docs/scope/015-scaffolding-and-generators.md))
2. Application bootstrap works consistently. ([007](./docs/scope/007-application-lifecycle-and-providers.md))
3. Dependency injection is reliable. ([004](./docs/scope/004-container.md))
4. Module boundaries are enforced. ([008](./docs/scope/008-module-system.md))
5. HTTP engine is replaceable. ([009](./docs/scope/009-http-kernel-and-engine-adapter.md))
6. PostgreSQL, MySQL, and SQLite work. ([019](./docs/scope/019-database-drivers.md))
7. Migration and rollback are reliable. ([017](./docs/scope/017-migrations-and-seeders.md))
8. Authentication and authorization work. ([020](./docs/scope/020-authentication-core.md), [021](./docs/scope/021-token-authentication.md), [022](./docs/scope/022-session-authentication.md), [023](./docs/scope/023-oauth2-and-oidc.md), [024](./docs/scope/024-authorization.md), [025](./docs/scope/025-multi-tenant-authorization.md))
9. Queue processing and retries work. ([027](./docs/scope/027-queue.md))
10. Cache and storage adapters work. ([028](./docs/scope/028-cache.md), [029](./docs/scope/029-storage.md))
11. OpenAPI generation is consistent. ([033](./docs/scope/033-openapi.md))
12. Angular SDK generation works. ([035](./docs/scope/035-frontend-sdk-and-angular-integration.md))
13. Testing utilities are available. ([034](./docs/scope/034-testing-utilities.md))
14. Graceful shutdown works. ([007](./docs/scope/007-application-lifecycle-and-providers.md), [039](./docs/scope/039-reference-application-and-deployment.md))
15. Logging and observability are integrated. ([006](./docs/scope/006-logging.md), [036](./docs/scope/036-observability.md))
16. Security requirements pass. ([037](./docs/scope/037-security-hardening-and-audit-logging.md))
17. Documentation is complete. ([040](./docs/scope/040-documentation.md))
18. No critical architecture violations remain. ([039](./docs/scope/039-reference-application-and-deployment.md))

## Engineering governance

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

## Success metrics

- Time required to scaffold a new application.
- Time required to implement a standard CRUD module.
- Number of external dependencies.
- Framework overhead under representative workloads.
- Test coverage of framework contracts.
- Number of architecture boundary violations.
- Compatibility between minor releases.
- Successful production deployment of reference applications.

## Implementation strategy

Build the framework from the inside out. First establish the core, container, provider system, module boundaries, and HTTP contracts. Then implement database, authentication, and application services. Do not build all Laravel features simultaneously.

The first reference application should be a realistic modular monolith containing authentication, employee management, and basic transactional workflows. This application becomes the integration test for Ala's architecture and developer experience.

## Repository

```text
README.md      what Ala is (this file)
docs/scope/    the build plan: index.md plus one file per scope
```

The `packages/`, `adapters/`, `integrations/`, and `templates/` folders appear once [000 Stack and Architecture](./docs/scope/000-stack-and-architecture.md) scaffolds the workspace.
