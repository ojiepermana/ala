# 019 - Database Drivers · needs a decision

[Scope index](./index.md) · Phase: M2

Add the remaining SQL databases, so PostgreSQL, MySQL, and SQLite all work behind the same contract.

**Done when:** PostgreSQL, MySQL and SQLite pass the same contract tests for transactions, migrations and the optional query builder. The reference app uses that tested subset and switches by configuration alone. Document dialect specific SQL as such: changing configuration does not promise to translate arbitrary application SQL. `Bun.SQL` already speaks all three databases, so this scope delivers the shared conformance suite and a documented list of dialect differences (MySQL has no `INSERT ... RETURNING` and commits on a schema change; SQLite has one connection and no `reserve`), not three packages that wrap the same client. A separate adapter package exists only where an external driver is really needed.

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
