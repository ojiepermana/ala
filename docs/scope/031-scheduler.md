# 031 - Scheduler · needs a decision

[Scope index](./index.md) · Phase: M2

Run commands on a schedule defined in code, safely even when several servers are running.

**Done when:** `schedule:run` runs a due command on its cron schedule and logs the result. Runs do not overlap, and only one server runs a given scheduled occurrence when distributed coordination is enabled. Importing the HTTP app starts no scheduler timers and acquires no scheduler locks. Build on native `Bun.cron` (in process scheduling with time zones, where runs never stack inside one process) and `Bun.cron.parse` rather than a cron parsing dependency. A long running `schedule:work` is the default way to run it, and `schedule:run` stays for a system cron entry. What Ala adds is coordination across servers, through the lock contract in [028](./028-cache.md).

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
