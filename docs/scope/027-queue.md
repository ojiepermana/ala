# 027 - Queue · needs a decision

[Scope index](./index.md) · Phase: M2

Run work in a separate worker with visible retry and failure handling. A job carries data, not a live request, database transaction or container instance.

**Done when:** `queue:work` runs each job in a fresh scope; delayed jobs and queued listeners run, failures retry with backoff, and exhausted jobs remain visible. Workers finish current work on shutdown and recover after a crash. Memory, SQL (`Bun.SQL`), Redis (built on native `Bun.redis`), and NATS adapters pass the shared contract suite, so single server deployments can run background jobs on SQLite or PostgreSQL before adding an external broker. A deterministic queue fake ships with the contract for fast feature tests, and the quickstart starts neither a worker nor a broker connection. The SQL adapter claims a job differently on each database (for example a row lock that skips locked rows on PostgreSQL and MySQL, and an immediate write transaction with WAL on SQLite so the worker and the web process can share the file), so each of the three passes the suite on its own. A job dispatched inside a database transaction on the SQL queue's own connection commits or rolls back with it; on any other adapter dispatch waits until the transaction commits. The Redis adapter documents what native `Bun.redis` lacks (Cluster and Sentinel), and the contract allows an adapter built on another client. The worker publishes job start, end, and failure on `node:diagnostics_channel` for [036](./036-observability.md).

- [ ] Design it (spec): `/architect Queue`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-010 Events and Queue** (the part this scope covers)

- Job dispatch.
- Queue workers.
- Retry and backoff.
- Failed jobs.
- Delayed jobs.
- Graceful worker shutdown.

Event dispatching and listeners are in [026](./026-events.md).

**FR-016 CLI** (the part this scope covers)

- Queue commands.

**Expected commands**

```bash
ala queue:work
```

**Technology named in the requirements**

- Queue: Redis / NATS

**Non functional requirements: Reliability** (the part this scope covers)

- Queue worker recovery.

**Non functional requirements: Performance** (the part this scope covers)

- Configurable concurrency.

**Version 1.0 acceptance criteria**

- Criterion 9: Queue processing and retries work.

**Milestones**

- M2 (Framework Beta): Queue.

**Packages**

- `packages/queue`
- `adapters/redis`
- `adapters/nats`
