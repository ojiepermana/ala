# 008 - Module System · needs a decision

[Scope index](./index.md) · Phase: M1

Business modules with real walls: each module registers explicitly, exposes a public API, and hides its internals, so a modular monolith can be split later.

**Done when:** a module registers with its own provider and routes and follows the app lifecycle; another module can reach it only through its public contract; reaching into another module's internals, or a dependency cycle between modules, fails an automated check; the reference app runs two modules that talk through a contract.

- [ ] Design it (spec): `/architect Module System`

**PRD:** section 8 · section 4.2 · V1 criterion 4
