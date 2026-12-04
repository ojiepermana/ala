# 019 - Database Drivers · needs a decision

[Scope index](./index.md) · Phase: M2

Add the remaining SQL databases, so PostgreSQL, MySQL, and SQLite all work behind the same contract.

**Done when:** all three drivers pass the same database conformance tests, including transactions, migrations, and the query builder; switching the reference app from one to another is a config change only.

- [ ] Design it (spec): `/architect Database Drivers`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-007 Database** (the part this scope covers)

- PostgreSQL.
- MySQL.
- SQLite.

**Technology named in the requirements**

- Database Drivers: Bun.SQL and external adapters

**Engineering governance** (the part this scope covers)

- Every new adapter must have conformance tests against its corresponding contract.

**Version 1.0 acceptance criteria**

- Criterion 6: PostgreSQL, MySQL, and SQLite work.

**Milestones**

- M2 (Framework Beta): Database.

**Packages**

- `adapters/postgres`
- `adapters/mysql`
- `adapters/sqlite`
