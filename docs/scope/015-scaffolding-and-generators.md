# 015 - Scaffolding and Generators · needs a decision

[Scope index](./index.md) · Phase: M1

Start a new app and add pieces to it from the command line, in the standard layout, so a CRUD module takes minutes.

**Done when:** `new` creates a local SQLite API app that boots on native `Bun.serve` and passes `bun test` without Docker or external brokers. `make:module` creates a flat module (`index.ts`, `routes.ts`, and service files) by default so the employee route needs no empty architecture directories, while an opt in flag scaffolds layered `domain`, `application`, `infrastructure`, and `presentation` folders when a complex module needs them. `make:controller` and `make:service` remain available on demand; generated files follow module boundaries and pass lint and type checks unchanged. Other packages can register generators. A `bun create` initializer (a `create-*` package) is the documented way in and produces the same app as `new`, so a newcomer installs nothing globally first. The first working scaffold is exercised in the [early employee proof](../quickstart.md).

- [ ] Design it (spec): `/architect Scaffolding and Generators`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-016 CLI** (the part this scope covers)

- Project scaffolding.
- Code generators.

**Expected commands**

```bash
ala new my-app
ala make:module employee
ala make:controller EmployeeController
ala make:service EmployeeService
```

`make:model` is in [018](./018-query-builder-and-repositories.md) and `make:migration` is in [017](./017-migrations-and-seeders.md).

**Module layout the generators produce**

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

**Product goals** (the part this scope covers)

- Reduce repetitive backend development.

**Version 1.0 acceptance criteria**

- Criterion 1: New applications can be scaffolded through CLI.

**Project success metrics** (the part this scope covers)

- Time required to scaffold a new application.
- Time required to implement a standard CRUD module.

**Templates**

- `templates/api`

The `web` and `fullstack` templates are in [041](./041-starter-templates.md).
