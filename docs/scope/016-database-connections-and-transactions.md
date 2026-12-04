# 016 - Database Connections and Transactions · needs a decision

[Scope index](./index.md) · Phase: M2

Talk to a SQL database through a contract: managed connections, native SQL with parameters, and transactions. One driver first, proven end to end.

**Done when:** the reference app writes and reads an employee record in a real database; every value goes in as a parameter, never by building strings; a failed transaction rolls back fully; connections are pooled, several named connections can live side by side, and all of them close on shutdown.

- [ ] Design it (spec): `/architect Database Connections and Transactions`

**PRD:** FR-007 (connection management, native SQL, transactions, pooling, multiple connections) · section 10 (Reliability, Security) · package `database`
