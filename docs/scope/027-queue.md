# 027 - Queue · needs a decision

[Scope index](./index.md) · Phase: M2

Run work in the background: you dispatch a job, a worker picks it up, and a failure is retried and never lost.

**Done when:** `queue:work` processes dispatched jobs; a failing job retries with backoff and then lands in a failed jobs list; delayed jobs run on time; a worker finishes its current job before it stops and recovers after a crash; event listeners marked to run later go through the queue; the Redis and NATS backends pass the same conformance tests.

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
