# 039 - Reference Application and Deployment · needs a decision

[Scope index](./index.md) · Phase: M3

Finish the reference app as a realistic modular monolith (authentication, employee management, a basic transactional workflow) and run it in production. It is the integration test for the whole framework.

**Done when:** grow the same employee example into authentication, employee management and a transactional workflow using only public framework APIs. The app stays flat by default, with one module layered to show the growth path. Keep its local SQLite path and integration tests runnable without external services. A single file executable build with the chosen deployment adapters runs in an environment that mirrors production, passes health checks and shuts down gracefully under load.

- [ ] Design it (spec): `/architect Reference Application and Deployment`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Implementation strategy** (the part this scope covers)

- The first reference application should be a realistic modular monolith containing authentication, employee management, and basic transactional workflows.
- This application becomes the integration test for Ala's architecture and developer experience.

The first thread of this app is built in [003](./003-walking-skeleton.md), and every scope after it adds to the app.

**Product overview** (the part this scope covers)

Ala provides a complete ecosystem for building enterprise applications, ERP systems, SaaS platforms, APIs, and distributed backend services.

**Product goals** (the part this scope covers)

- Support enterprise application requirements.

**Module layout**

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

**FR-016 CLI** (the part this scope covers)

- Build and optimization commands.

**Expected commands**

```bash
ala build
```

**Version 1.0 acceptance criteria**

- Criterion 14: Graceful shutdown works.
- Criterion 18: No critical architecture violations remain.

**Project success metrics** (the part this scope covers)

- Time required to implement a standard CRUD module.
- Successful production deployment of reference applications.

**Milestones**

- M3 (Release Candidate): Production deployment.
