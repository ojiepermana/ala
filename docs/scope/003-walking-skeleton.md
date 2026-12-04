# 003 - Walking Skeleton · Beta

[Scope index](./index.md) · Phase: Skeleton

The thinnest real thread through every layer, run from the reference app: one command boots the app, loads config, registers one provider and one module, resolves a service from the container, and serves one validated route through the HTTP engine adapter. Nothing is faked. It leans on the decisions from 000 and 002, and every later scope thickens one segment of it.

**Done when:** starting the reference app from the command line serves one route that validates input, calls an injected service, and returns JSON; bad input returns a consistent error; a stop signal shuts the app down cleanly; one HTTP test proves the whole path.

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
