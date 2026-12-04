# 017 - Migrations and Seeders · needs a decision

[Scope index](./index.md) · Phase: M2

Change the database schema in versioned steps that can be reversed, and fill it with starting data.

**Done when:** a developer creates the quickstart's employee table from an empty SQLite file using `make:migration` and `migrate`, without a model or Docker. Pending migrations run in order and are recorded; a second run makes no change, rollback reverses the last batch, and failures leave a known state. On MySQL a schema change commits the open transaction, so a failed migration there cannot be rolled back as a unit; the spec says what a known state means on each database, and the docs repeat it. Migrations load through static imports or embedded files, so `migrate` also runs from the single file executable. Seeders run on demand.

- [ ] Design it (spec): `/architect Migrations and Seeders`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-007 Database** (the part this scope covers)

- Migration.
- Seeder.

**FR-016 CLI** (the part this scope covers)

- Database commands.

**Expected commands**

```bash
ala make:migration create_employees
ala migrate
ala migrate:rollback
```

**Non functional requirements: Reliability** (the part this scope covers)

- Safe migration execution.

**Version 1.0 acceptance criteria**

- Criterion 7: Migration and rollback are reliable.

**Milestones**

- M2 (Framework Beta): Migration.

**Packages**

- `packages/migration`
