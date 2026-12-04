# 019 - Database Drivers · needs a decision

[Scope index](./index.md) · Phase: M2

Add the remaining SQL databases, so PostgreSQL, MySQL, and SQLite all work behind the same contract.

**Done when:** all three drivers pass the same database conformance tests, including transactions, migrations, and the query builder; switching the reference app from one to another is a config change only.

- [ ] Design it (spec): `/architect Database Drivers`

**PRD:** FR-007 (PostgreSQL, MySQL, SQLite) · V1 criterion 6 · adapters `postgres`, `mysql`, `sqlite`
