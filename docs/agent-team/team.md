# Agent team: run af-20261204-000

- Runtime: Claude Code in the Claude desktop app. Host session launcher (`start_session`), cross-session `SendMessage`, and `Agent` subagents are callable.
- Execution mode: Linked Sessions. The Leader coordinates, integrates, runs `scope` and `sync`; one sub-session implements.
- Workflow skills found in `~/.claude/skills`: scope, audit, architect, develop, check, test, document, sync, debug.
- Placement: develop, test, document run inline in the sub-session; check verify helpers and the check review reviewer are delegated from inside it.
- Review contrast: author is Opus, so the installed review table selects Sonnet, which is weaker than the author. Disclosed to the user at intake.
- Decision mode: auto (skill default).
