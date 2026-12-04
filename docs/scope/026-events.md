# 026 - Events · needs a decision

[Scope index](./index.md) · Phase: M2

Let parts of an app react to what happened without knowing each other: one side dispatches an event, listeners handle it.

**Done when:** reference modules exchange events through public contracts and ordinary listener functions. Dispatch waits for local listeners, including promises, and reports failures without hiding other listeners. Only listeners explicitly marked for later use the queue; an `async` function alone does not require a broker. An in memory event fake ships with the contract so feature tests can assert dispatched events without running side effects.

- [ ] Design it (spec): `/architect Events`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-010 Events and Queue** (the part this scope covers)

- Event dispatching.
- Event listeners.
- Synchronous and asynchronous execution.

Jobs, workers, retries, and failed jobs are in [027](./027-queue.md).

**Module architecture** (the part this scope covers)

- Cross module contracts.

**Milestones**

- M2 (Framework Beta): Events.

**Packages**

- `packages/events`
