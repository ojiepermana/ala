# 034 - Testing Utilities · needs a decision

[Scope index](./index.md) · Phase: M3

The test helpers an app developer gets from the framework, so feature tests are short and trustworthy.

**Done when:** a test can call the app over HTTP without opening a network port; each database test starts from a clean state; factories build records; queue and event fakes record what was dispatched; a service can be swapped for a mock through the container; the adapter conformance tests can be reused by adapters written outside the framework; the `test` command runs it all.

- [ ] Design it (spec): `/architect Testing Utilities`

**PRD:** FR-017 · section 7 · V1 criterion 13 · package `testing`
