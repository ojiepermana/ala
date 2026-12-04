# 016 - Database Connections and Transactions · needs a decision

[Scope index](./index.md) · Phase: M2

Talk to a SQL database through a contract: managed connections, native SQL with parameters, and transactions. One driver first, proven end to end.

**Done when:** the reference app writes and reads an employee record in a real database; every value goes in as a parameter, never by building strings; a failed transaction rolls back fully; connections are pooled, several named connections can live side by side, and all of them close on shutdown.

- [ ] Design it (spec): `/architect Database Connections and Transactions`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-007 Database** (the part this scope covers)

- Database connection management.
- Native SQL.
- Transaction management.
- Connection pooling.
- Multiple connections.

Migration and seeder are in [017](./017-migrations-and-seeders.md). Query builder, repository support, and soft delete are in [018](./018-query-builder-and-repositories.md). The first driver is built here, and the full set of PostgreSQL, MySQL, and SQLite is in [019](./019-database-drivers.md).

**Product principles** (the part this scope covers)

- Database Independence.

**Dependency rules** (the part this scope covers)

- Application must not depend on database implementations.
- All external integrations must be replaceable.

**Technology named in the requirements**

- Database Drivers: Bun.SQL and external adapters

**Non functional requirements: Performance** (the part this scope covers)

- Connection pooling.

**Non functional requirements: Reliability** (the part this scope covers)

- Database connection cleanup.

**Non functional requirements: Security** (the part this scope covers)

- SQL parameterization.

**Milestones**

- M2 (Framework Beta): Database, transactions.

**Packages**

- `packages/database`
