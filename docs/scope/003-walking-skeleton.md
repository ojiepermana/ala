# 003 - Walking Skeleton · Beta

[Scope index](./index.md) · Phase: Skeleton

The thinnest real thread through every layer, run from the reference app: one command boots the app, loads config, registers one provider and one module, resolves a service from the container, and serves one validated route through the HTTP engine adapter. Nothing is faked. It leans on the decisions from 000 and 002, and every later scope thickens one segment of it.

**Done when:** starting the reference app from the command line serves one route that validates input, calls an injected service, and returns JSON; bad input returns a consistent error; a stop signal shuts the app down cleanly; one HTTP test proves the whole path.

- [ ] Build it: `/develop Walking Skeleton`

**PRD:** section 15 · milestone M0 (DI prototype, module system prototype)
