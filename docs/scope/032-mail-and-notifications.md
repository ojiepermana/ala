# 032 - Mail and Notifications · needs a decision

[Scope index](./index.md) · Phase: M2

Send mail through a transport that can be replaced, and send one notification through several channels.

**Done when:** a templated mail goes out through the SMTP adapter; a notification goes out on each of its channels; sending can run through the queue; the delivery status is recorded, and a failure is retried or reported.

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
