# 034 - Testing Utilities · needs a decision

[Scope index](./index.md) · Phase: M3

The test helpers an app developer gets from the framework, so feature tests are short and trustworthy.

**Done when:** a test can call the app over HTTP without opening a network port; each database test starts from a clean state; factories build records; queue and event fakes record what was dispatched; a service can be swapped for a mock through the container; the adapter conformance tests can be reused by adapters written outside the framework; the `test` command runs it all.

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
