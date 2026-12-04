# 028 - Cache · needs a decision

[Scope index](./index.md) · Phase: M2

Keep computed values for a while behind one contract, in memory for one process or in a shared store for many.

**Done when:** get, set, and delete work with a time to live; values can be invalidated on demand, and by tag where the store supports it; atomic operations work where the store supports them; the memory and Redis stores pass the same conformance tests.

- [ ] Design it (spec): `/architect Cache`

**PRD:** FR-011 · V1 criterion 10 · package `cache`, adapter `redis`
