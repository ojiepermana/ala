# 028 - Cache · needs a decision

[Scope index](./index.md) · Phase: M2

Keep computed values for a while behind one contract, in memory for one process or in a shared store for many.

**Done when:** memory, SQL (`Bun.SQL`), and Redis (built on native `Bun.redis` without external npm Redis clients where Bun's primitive suffices) pass the shared get, set, delete, expiry, and invalidation tests. Stores declare support for tags and atomic operations; an unsupported operation reports that limit rather than silently doing less. Choosing memory or SQL cache needs no Redis client or connection. An atomic lock (acquire with an expiry, release only by its owner) is part of the contract where the store supports it; the scheduler in [031](./031-scheduler.md) and unique jobs in [027](./027-queue.md) use it and do not build their own. The Redis adapter documents what native `Bun.redis` lacks (Cluster and Sentinel) and the server version it needs.

- [ ] Design it (spec): `/architect Cache`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-011 Cache**

- Memory cache.
- Redis cache.
- TTL.
- Tags where supported.
- Cache invalidation.
- Atomic operations where supported.

**Technology named in the requirements**

- Cache: Memory / Redis

**Version 1.0 acceptance criteria**

- Criterion 10: Cache and storage adapters work.

**Milestones**

- M2 (Framework Beta): Cache.

**Packages**

- `packages/cache`
- `adapters/redis`
