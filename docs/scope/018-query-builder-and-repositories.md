# 018 - Query Builder and Repositories · needs a decision

[Scope index](./index.md) · Phase: M2

Offer typed query composition and repositories without turning records into Active Record objects. Native SQL remains a supported way to implement a module's data access contract.

**Done when:** the employee module works without Kysely or a model base class; with Kysely enabled, typed queries still execute as parameterized SQL, and `db:types` generates table types from the database schema so developers write no duplicate row interfaces. The early employee proof borrows a first slice of `db:types`, because a tagged template result carries no type from the schema without it. First class offset and cursor pagination helpers return standardized metadata that matches resource and OpenAPI schemas. A repository that supports soft delete hides deleted rows by default and can restore them. `make:model` generates a data shape with no persistence methods required. A route can explicitly register a resolver backed by its module contract; a parameter name alone never selects a table.

- [ ] Design it (spec): `/architect Query Builder and Repositories`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-007 Database** (the part this scope covers)

- Query Builder.
- Repository support.
- Soft delete.

**FR-004 Routing** (the part this scope covers)

- Route model binding.

**Non goals** (the part this scope covers)

- Building a mandatory ORM.

**Technology named in the requirements**

- Query Builder: Optional Kysely integration

**Module architecture** (the part this scope covers)

- No direct access to another module's internal repositories.

**Expected commands**

```bash
ala make:model Employee
```

**Milestones**

- M2 (Framework Beta): Database.

**Packages**

- `packages/query-builder`
