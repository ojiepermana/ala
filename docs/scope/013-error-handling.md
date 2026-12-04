# 013 - Error Handling · needs a decision

[Scope index](./index.md) · Phase: M1

One place where exceptions become responses, so every API error looks the same to a client.

**Done when:** any thrown error, expected or not, becomes a response in one standard error shape with the right status; validation, not found, and forbidden errors each map predictably; unexpected errors are logged with their correlation id and never leak internals to the client.

- [ ] Design it (spec): `/architect Error Handling`

**PRD:** FR-005 (exception handling) · section 9 (standardized API errors) · section 10 (Reliability) · milestone M1
