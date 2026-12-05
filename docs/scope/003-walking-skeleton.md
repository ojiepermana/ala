# 003 - Walking Skeleton · Beta

[Scope index](./index.md) · Phase: Skeleton · spec [0004](../specs/0004-walking-skeleton/index.md) · code `packages/ala-js/src/http/`, `packages/ala-js/src/routing/`, `packages/ala-js/src/core/`, `apps/reference/`

The thinnest real thread through every layer, run from the reference app: one command boots the app, loads config, registers one module through its setup function, hands a service its dependencies as plain arguments, and serves one validated route through the default HTTP engine. A container token appears only where a replaceable contract needs one. Nothing is faked. It leans on the decisions from 000 and 002, and every later scope thickens one segment of it.

**Done when:** one command boots the reference app; a plain function validates input, calls a service, and returns JSON through the default native `Bun.serve` HTTP engine. Bad input returns a consistent error, a stop signal shuts down cleanly, and a portless `app.fetch` HTTP test proves the path. Do not require a database, an external HTTP framework, or a generated client to complete this scope.

Next, run the [employee proof in the scope index](./index.md#what-to-prove-first) before building out the subsystems. This is where persistence, a scaffold and a test without a port first meet.

- [x] Design it (spec): `/architect Walking Skeleton`
- [x] Build it: `/develop Walking Skeleton`
  - [x] Typing and signal probes, then the thin thread: kernel, `createApp`, and the reference app booted by one command (AC-1, AC-8, AC-9, AC-10, AC-13)
  - [x] The validated route and the error shape: Standard Schema body, `422`, `400`, parameters, `404`, `405`, `500` (AC-2, AC-3, AC-4, AC-5, AC-6, AC-7)
  - [x] Missing dependency guard and boot errors (AC-9, AC-10)
  - [x] Config and graceful shutdown on a stop signal (AC-1, AC-11, AC-12)
  - [x] Served path test, outside view, and READMEs (AC-13, AC-14)
- [x] Verify it: `/check verify Walking Skeleton`
- [x] Test it: `/test Walking Skeleton`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the build. The whole product is described in the [README](../../README.md).

**Implementation strategy**

- Build the framework from the inside out.
- First establish the core, container, provider system, module boundaries, and HTTP contracts.
- Then implement database, authentication, and application services.
- Do not build all Laravel features simultaneously.
- The first reference application should be a realistic modular monolith containing authentication, employee management, and basic transactional workflows.
- This application becomes the integration test for Ala's architecture and developer experience.

The reference app is finished in [039](./039-reference-application-and-deployment.md).

**Milestones**

- M0 (Architecture and RFC): DI prototype, module system prototype.
