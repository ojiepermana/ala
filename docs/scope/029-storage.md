# 029 - Storage · needs a decision

[Scope index](./index.md) · Phase: M2

Save and read files through one contract, on local disk or an S3 compatible store, including uploads that arrive in a request.

**Done when:** an upload is checked for type and size before it is stored; files can be written, read, streamed, and deleted on both stores; a temporary link can be created where the store supports it; both stores pass the same conformance tests.

- [ ] Design it (spec): `/architect Storage`

**PRD:** FR-012 · section 10 (file validation) · V1 criterion 10 · package `storage`, adapter `s3`
