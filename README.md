# Ala

**Laravel-inspired developer experience, native Bun and TypeScript architecture.**

> **Status: planning.** Nothing is published or installable yet. The work is split into numbered scopes, and the [scope index](./docs/scope/index.md) shows where each one stands.

Ala is an application framework built on Bun and TypeScript for enterprise applications, ERP systems, SaaS platforms, and APIs. It adopts familiar Laravel concepts and implements them with native TypeScript and Bun idioms. [AdonisJS](https://adonisjs.com/), which brought the same ideas to Node.js, is the prior art we study along the way.

## Principles

- **Progressive disclosure without ceremony:** start with a flat module, a plain `async` function, and Web `Request` and `Response`. Controllers, providers, policies, layered domain folders, and an `ala` CLI are ready as the app grows.
- **Native Bun speed and zero bloat defaults:** built directly on `Bun.serve`, `Bun.SQL` tagged templates, `Bun.redis`, `Bun.s3`, `Bun.password`, and `bun test`. Run a full app with sessions, queues, cache, and local mail on SQLite or PostgreSQL before adding external brokers.
- **Modular monolith first:** one deployable application made of modules with enforced public boundaries, ready to split into services later.
- **API first for every frontend:** declare Standard Schema routes once to infer handler types, emit OpenAPI, and generate a framework-agnostic TypeScript SDK for React, Vue, Svelte, TanStack, or Angular (with Angular as the first official enterprise adapter).
- **Replaceable infrastructure, testable by default:** the HTTP engine, database, queue, cache, storage, and mail live behind contracts and ship with deterministic test fakes for the queue, mail, and storage. A fake belongs to one app instance, not a global static, so tests can run side by side.
- **No mandatory ORM:** parameterized native SQL and first-class pagination on PostgreSQL, MySQL, and SQLite, with optional Kysely integration.

Read [Your first employee endpoint](./docs/quickstart.md) for the developer experience we plan to prove first, and the [JavaScript and Bun design guide](./docs/js-bun-idioms.md) for how we evaluate new abstractions and dependencies.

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

## Planned CLI

```bash
ala new my-app
ala serve
ala tinker
ala make:module employee
ala migrate
ala db:types
ala route:list
ala queue:work
ala test
```

## Technology stack

| Component | Technology |
|---|---|
| Runtime and tooling | Bun 1.4+, Bun Workspaces, Bun Test |
| Language | TypeScript |
| HTTP engine | Native `Bun.serve` default, optional Elysia adapter |
| Validation | Standard Schema compatible (`@standard-schema/spec`) |
| Database | `Bun.SQL` tagged templates (PostgreSQL, MySQL, SQLite), optional Kysely |
| Queue, session, and cache | SQLite / SQL (`Bun.SQL`), memory, native `Bun.redis`, NATS |
| Storage | Local (`Bun.file`), S3 compatible (`Bun.s3`) |
| API and SDK | OpenAPI, framework-agnostic `@hey-api/openapi-ts`, official Angular adapter |
| Observability | Structured logs, OpenTelemetry |

## Roadmap

| Milestone | Delivers | Scopes |
|---|---|---|
| M0: Architecture | Monorepo, conventions, core contracts, walking skeleton | 000 to 003 |
| M1: Alpha | Container, configuration, providers, modules, HTTP, routing, validation, CLI | 004 to 015 |
| M2: Beta | Database, authentication, authorization, events, queue, cache, storage, OpenAPI | 016 to 033 |
| M3: Release candidate | Testing, Angular SDK, observability, security, benchmarks, documentation | 034 to 040 |
| M4: Version 1.0 | Starter templates, authentication starter, stable APIs, release policy | 041 to 043 |

## Repository

```text
README.md               what Ala is (this file)
docs/quickstart.md      the first developer journey (design target)
docs/js-bun-idioms.md   design and review criteria
docs/scope/             the build plan: index.md plus one file per scope
```
