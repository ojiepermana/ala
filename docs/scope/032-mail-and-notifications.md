# 032 - Mail and Notifications · needs a decision

[Scope index](./index.md) · Phase: M2

Send mail through a transport that can be replaced, and send one notification through several channels.

**Done when:** local `memory` and `log` transports work out of the box alongside the SMTP adapter so development and automated `Mail` and `Notification` fake assertions never require a live mail server. A templated message can be sent and awaited synchronously without a queue, while queued delivery uses the job contract, records status, and retries or reports failure. The default API app does not load a mail transport or require credentials to boot.

- [ ] Design it (spec): `/architect Mail and Notifications`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-014 Mail and Notifications**

- SMTP adapter.
- Mail templates.
- Notification channels.
- Queue integration.
- Delivery status and failure handling.

**Packages**

- `packages/mail`
- `packages/notifications`
- `adapters/smtp`

The requirements name no milestone for this. It sits in M2, after the queue it leans on.
