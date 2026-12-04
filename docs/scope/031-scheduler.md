# 031 - Scheduler · needs a decision

[Scope index](./index.md) · Phase: M2

Run commands on a schedule defined in code, safely even when several servers are running.

**Done when:** a task with a cron expression runs when it is due through `schedule:run`; a task that is still running is not started a second time; with several servers only one of them runs a given task; every run is logged with its result.

- [ ] Design it (spec): `/architect Scheduler`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-013 Scheduler**

- Scheduled commands.
- Cron expressions.
- Overlap prevention.
- Distributed execution controls.
- Task logging.

**FR-016 CLI** (the part this scope covers)

- Scheduler commands.

**Expected commands**

```bash
ala schedule:run
```

**Packages**

- `packages/scheduler`

The requirements name no milestone for this. It sits in M2, after the queue and cache it leans on.
