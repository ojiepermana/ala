# 005 - Configuration

[Scope index](./index.md) · Phase: M1 · spec [0006](../specs/0006-configuration/index.md) · code `packages/ala-js/src/config/`, `packages/ala-js/src/signing/`, `packages/ala-js/src/support/`, `packages/ala-js/src/testing/`, `apps/reference/`

Load settings and environment values once at startup and hand them to the rest of the app in typed form, with secrets kept out of code.

**Done when:** config files and Bun environment values are validated once at startup and injected as typed config. Missing required settings stop startup with a clear message; secrets never appear in logs or errors. The SQLite starter boots without credentials for services it has not enabled. One application key, with a list of earlier keys for rotation, is validated at startup and backs a single Web Crypto signer. Later scopes share it (tokens in [021](./021-token-authentication.md), session cookies in [022](./022-session-authentication.md), temporary URLs for local storage in [029](./029-storage.md), CSRF in [030](./030-http-protection.md)) and do not invent their own.

- [x] Design it (spec): `/architect Configuration`
- [x] Build it: `/develop Configuration`
  - [x] The thin thread: `loadConfig` in `ala-js/config`, and the reference app booting on it (AC-1, AC-2, AC-7, AC-19, part of AC-17)
  - [x] Safe startup errors and the environment name: all problems at once, scrubbing, secret settings, `NODE_ENV` (AC-3, AC-4, AC-5, AC-6)
  - [x] Secret values: `secret`, `isSecret`, `secretList` (AC-8)
  - [x] The signer in `ala-js/signing`: keys, purposes, rotation, seal and open, derived secrets (AC-9 to AC-15)
  - [x] Test signer, the reference app's key check, READMEs, and the outside view (AC-16, AC-17, AC-18)
- [x] Verify it: `/check verify Configuration`
- [x] Test it: `/test Configuration`
- [x] Review it (fresh model): `/check review Configuration`
- [x] Document it: `/document Configuration`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**FR-001 Application Bootstrap** (the part this scope covers)

- Configuration loading.
- Environment management.

The rest of FR-001 is in [007](./007-application-lifecycle-and-providers.md) and [008](./008-module-system.md).

**Non functional requirements: Security** (the part this scope covers)

- Secret management.

**Milestones**

- M1 (Framework Alpha): Configuration.

**Packages**

- `packages/config`
