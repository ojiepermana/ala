# 031 - Scheduler · needs a decision

[Scope index](./index.md) · Phase: M2

Run commands on a schedule defined in code, safely even when several servers are running.

**Done when:** a task with a cron expression runs when it is due through `schedule:run`; a task that is still running is not started a second time; with several servers only one of them runs a given task; every run is logged with its result.

- [ ] Design it (spec): `/architect Scheduler`

**PRD:** FR-013 · section 7 · package `scheduler`
