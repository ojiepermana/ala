# 017 - Migrations and Seeders · needs a decision

[Scope index](./index.md) · Phase: M2

Change the database schema in versioned steps that can be reversed, and fill it with starting data.

**Done when:** `make:migration` creates a migration; `migrate` applies pending ones in order and records them; `migrate:rollback` reverses the last batch; a failed migration leaves the database in a known state; seeders load data on demand.

- [ ] Design it (spec): `/architect Migrations and Seeders`

**PRD:** FR-007 (migration, seeder) · section 7 · section 10 (safe migration execution) · V1 criterion 7 · package `migration`
