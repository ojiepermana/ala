# 029 - Storage · needs a decision

[Scope index](./index.md) · Phase: M2

Save and read files through one contract, on local disk or an S3 compatible store, including uploads that arrive in a request.

**Done when:** an upload is checked for type and size before it is stored; files can be written, read, streamed, and deleted on both stores; a temporary link can be created where the store supports it; both stores pass the same conformance tests.

- [ ] Design it (spec): `/architect Storage`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-012 Storage**

- Local storage.
- S3 compatible storage.
- File upload.
- File validation.
- Streaming.
- Temporary URLs where supported.

**Technology named in the requirements**

- Storage: Local / S3

**Non functional requirements: Security** (the part this scope covers)

- File validation.

**Non functional requirements: Performance** (the part this scope covers)

- Streaming support.

**Version 1.0 acceptance criteria**

- Criterion 10: Cache and storage adapters work.

**Milestones**

- M2 (Framework Beta): Storage.

**Packages**

- `packages/storage`
- `adapters/s3`
