# 028 - Cache · needs a decision

[Scope index](./index.md) · Phase: M2

Keep computed values for a while behind one contract, in memory for one process or in a shared store for many.

**Done when:** get, set, and delete work with a time to live; values can be invalidated on demand, and by tag where the store supports it; atomic operations work where the store supports them; the memory and Redis stores pass the same conformance tests.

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
