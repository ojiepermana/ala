# 003 - Walking Skeleton · Beta

[Scope index](./index.md) · Phase: Skeleton

The thinnest real thread through every layer, run from the reference app: one command boots the app, loads config, registers one module through its setup function, hands a service its dependencies as plain arguments, and serves one validated route through the default HTTP engine. A container token appears only where a replaceable contract needs one. Nothing is faked. It leans on the decisions from 000 and 002, and every later scope thickens one segment of it.

**Done when:** one command boots the reference app; a plain function validates input, calls a service, and returns JSON through the default native `Bun.serve` HTTP engine. Bad input returns a consistent error, a stop signal shuts down cleanly, and a portless `app.fetch` HTTP test proves the path. Do not require a database, an external HTTP framework, or a generated client to complete this scope.

Next, run the [employee proof in the scope index](./index.md#what-to-prove-first) before building out the subsystems. This is where persistence, a scaffold and a test without a port first meet.

- [ ] Build it: `/develop Walking Skeleton`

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
