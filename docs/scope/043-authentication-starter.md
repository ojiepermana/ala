# 043 - Authentication Starter · needs a decision

[Scope index](./index.md) · Phase: M4

Generate a working sign in flow into the app as code the app owns, so a new project does not rebuild registration, sign in, password reset, and email verification by hand. It takes number 043 because a number is never reused. Complete it alongside the starter templates in [041](./041-starter-templates.md), before the release in [042](./042-release-policy-and-version-1.md).

**Done when:** one command adds a flat authentication module to a new API app: registration, sign in, sign out, password reset, and email verification, written as ordinary module files the developer can read and change. It uses only public framework APIs: guards and hashing from [020](./020-authentication-core.md), tokens from [021](./021-token-authentication.md) or sessions from [022](./022-session-authentication.md), the shared signer from [005](./005-configuration.md), and mail from [032](./032-mail-and-notifications.md). It runs on the SQLite starter with the local mail transport, and its generated feature tests pass unchanged. An app that never runs the command installs and boots nothing extra.

- [ ] Design it (spec): `/architect Authentication Starter`

## Requirements

The product requirements (`BUN-PRD-001`, version 0.1.0) do not name this scope. It was added after a design review, because the requirements cover guards, password hashing, tokens, and sessions but name no password reset or email verification flow, and that flow is what most new apps write first. The requirements below are the ones it leans on. The whole product is described in the [README](../../README.md).

**Product principles** (the part this scope covers)

- Familiar Developer Experience.
- Production Ready Defaults.

**Product goals** (the part this scope covers)

- Reduce repetitive backend development.

**FR-008 Authentication** (what this scope builds on)

- Session authentication.
- JWT authentication.
- API tokens.
- Guards.
- Password hashing.

These are built in [020](./020-authentication-core.md), [021](./021-token-authentication.md), and [022](./022-session-authentication.md). This scope generates an app owned module on top of them.

**FR-016 CLI** (the part this scope covers)

- Code generators.

**Project success metrics** (the part this scope covers)

- Time required to scaffold a new application.

The requirements name no milestone for this. It sits in M4, beside the starter templates.
