# 032 - Mail and Notifications · needs a decision

[Scope index](./index.md) · Phase: M2

Send mail through a transport that can be replaced, and send one notification through several channels.

**Done when:** a templated mail goes out through the SMTP adapter; a notification goes out on each of its channels; sending can run through the queue; the delivery status is recorded, and a failure is retried or reported.

- [ ] Design it (spec): `/architect Mail and Notifications`

**PRD:** FR-014 · packages `mail`, `notifications`, adapter `smtp`
