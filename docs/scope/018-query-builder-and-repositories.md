# 018 - Query Builder and Repositories · needs a decision

[Scope index](./index.md) · Phase: M2

A typed way to build queries, and a repository pattern on top of it, without forcing an ORM on anyone.

**Done when:** queries are composed with their types checked at build time and still run as parameterized SQL; a repository gives a module its data access behind a contract; soft deleted rows are hidden by default and can be restored; `make:model` generates a model; a route parameter can resolve straight to a record.

- [ ] Design it (spec): `/architect Query Builder and Repositories`

**PRD:** FR-007 (query builder, repository support, soft delete) · FR-004 (route model binding) · section 2 (no mandatory ORM) · package `query-builder`
