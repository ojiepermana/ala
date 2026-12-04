# 034 - Testing Utilities · needs a decision

[Scope index](./index.md) · Phase: M3

The test helpers an app developer gets from the framework, so feature tests are short and trustworthy.

**Done when:** consolidate the early portless `app.fetch(new Request(...))` harness and the contract fakes introduced across M2 (`Events`, `Queue`, `Cache`, `Storage`, `Mail`) into one cohesive testing package for `bun test`. Provide fluent request and `actingAs` auth helpers, JSON and validation error assertions, instant `:memory:` SQLite database isolation per test, typed record factories, and container overrides. External adapters can import and run the conformance suites. `ala test` forwards to Bun Test and preserves failure exit codes; using helpers never requires the CLI. A fake belongs to one app instance, which the test app hands out, never to a global static. Tests in one file can then run under `test.concurrent`, and files under `bun test --parallel`, without sharing state.

- [ ] Design it (spec): `/architect Testing Utilities`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-017 Testing**

- Unit testing.
- Integration testing.
- Feature testing.
- HTTP testing.
- Database testing.
- Factories and seeders.
- Mocking.
- Queue and event fakes.
- Contract testing.

**FR-016 CLI** (the part this scope covers)

- Testing commands.

**Expected commands**

```bash
ala test
```

**Technology named in the requirements**

- Testing: Bun Test

**Engineering governance** (the part this scope covers)

- Every new adapter must have conformance tests against its corresponding contract.

**Non functional requirements: Maintainability** (the part this scope covers)

- Package level tests.

**Version 1.0 acceptance criteria**

- Criterion 13: Testing utilities are available.

**Milestones**

- M3 (Release Candidate): Testing framework.

**Packages**

- `packages/testing`
