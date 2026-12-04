# 027 - Queue · needs a decision

[Scope index](./index.md) · Phase: M2

Run work in the background: you dispatch a job, a worker picks it up, and a failure is retried and never lost.

**Done when:** `queue:work` processes dispatched jobs; a failing job retries with backoff and then lands in a failed jobs list; delayed jobs run on time; a worker finishes its current job before it stops and recovers after a crash; event listeners marked to run later go through the queue; the Redis and NATS backends pass the same conformance tests.

- [ ] Design it (spec): `/architect Queue`

**PRD:** FR-010 (job dispatch, queue workers, retry and backoff, failed jobs, delayed jobs, graceful worker shutdown) · section 10 (queue worker recovery) · V1 criterion 9 · package `queue`, adapters `redis`, `nats`
