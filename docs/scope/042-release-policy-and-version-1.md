# 042 - Release Policy and Version 1.0 · needs a decision

[Scope index](./index.md) · Phase: M4

Promise stability and keep the promise: versioning rules, compatibility guarantees, migration guides, and the 1.0 release itself.

**Done when:** publish the release and compatibility policy, stable public APIs for every package, and migration guides for breaking changes. An automated check detects a break, including a change to the generated client contract. All 18 PRD criteria pass; the [quickstart trial](./040-documentation.md) and [runtime budgets](./038-performance-benchmarking.md) have recorded results that meet their targets before 1.0 is published.

- [ ] Design it (spec): `/architect Release Policy and Version 1.0`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Version 1.0 acceptance criteria**

The framework can be considered stable when:

- Criterion 1: New applications can be scaffolded through CLI. Built in [015](./015-scaffolding-and-generators.md).
- Criterion 2: Application bootstrap works consistently. Built in [007](./007-application-lifecycle-and-providers.md).
- Criterion 3: Dependency injection is reliable. Built in [004](./004-container.md).
- Criterion 4: Module boundaries are enforced. Built in [008](./008-module-system.md).
- Criterion 5: HTTP engine is replaceable. Built in [009](./009-http-kernel-and-engine-adapter.md).
- Criterion 6: PostgreSQL, MySQL, and SQLite work. Built in [019](./019-database-drivers.md).
- Criterion 7: Migration and rollback are reliable. Built in [017](./017-migrations-and-seeders.md).
- Criterion 8: Authentication and authorization work. Built in [020](./020-authentication-core.md), [021](./021-token-authentication.md), [022](./022-session-authentication.md), [023](./023-oauth2-and-oidc.md), [024](./024-authorization.md), [025](./025-multi-tenant-authorization.md).
- Criterion 9: Queue processing and retries work. Built in [027](./027-queue.md).
- Criterion 10: Cache and storage adapters work. Built in [028](./028-cache.md), [029](./029-storage.md).
- Criterion 11: OpenAPI generation is consistent. Built in [033](./033-openapi.md).
- Criterion 12: Angular SDK generation works. Built in [035](./035-frontend-sdk-and-angular-integration.md).
- Criterion 13: Testing utilities are available. Built in [034](./034-testing-utilities.md).
- Criterion 14: Graceful shutdown works. Built in [007](./007-application-lifecycle-and-providers.md), [039](./039-reference-application-and-deployment.md).
- Criterion 15: Logging and observability are integrated. Built in [006](./006-logging.md), [036](./036-observability.md).
- Criterion 16: Security requirements pass. Built in [037](./037-security-hardening-and-audit-logging.md).
- Criterion 17: Documentation is complete. Built in [040](./040-documentation.md).
- Criterion 18: No critical architecture violations remain. Built in [039](./039-reference-application-and-deployment.md).

**Milestones**

- M4 (Version 1.0): Stable APIs, compatibility guarantees, migration guides, release policy.

Official documentation is in [040](./040-documentation.md). Starter templates are in [041](./041-starter-templates.md).

**Non functional requirements: Maintainability** (the part this scope covers)

- Semantic versioning.
- Backward compatibility policy.

**Engineering governance** (the part this scope covers)

- Breaking changes require migration documentation.

**Project success metrics** (the part this scope covers)

- Compatibility between minor releases.
