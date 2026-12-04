# 026 - Events · needs a decision

[Scope index](./index.md) · Phase: M2

Let parts of an app react to what happened without knowing each other: one side dispatches an event, listeners handle it.

**Done when:** an event reaches all of its listeners; listeners run in the same request by default and can be marked to run later; a failing listener is reported and does not hide the others; modules in the reference app talk through events.

- [ ] Design it (spec): `/architect Events`

**PRD:** FR-010 (event dispatching, event listeners, synchronous and asynchronous execution) · package `events`
