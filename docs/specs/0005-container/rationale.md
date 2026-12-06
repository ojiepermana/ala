# 0005. Container: rationale

The decision record for [spec 0005](./index.md). A build does not need this file.

## Context

FR-002 asks for dependency injection with singleton, transient, and scoped lifetimes, constructor injection, interface binding, factory binding, cycle detection, and lifecycle hooks. Version 1.0 criterion 3 says it must be reliable. Scope 004 adds that there is no reflection and no decorators, that a small module needs no token at all, and that a test must prove two interleaved requests never share scoped state.

Spec 0003 already fixed the wiring rule. A module's `setup` runs once and receives plain named values (W1). Services take arguments and never look anything up (W2). The container is optional machinery behind `provide`, and a scoped value reaches a handler through its context (W5). Every `createApp` call is independent (W6). So the container cannot be the thing app code talks to; it has to produce what `createApp` already accepts.

Three forces pull against each other. First, failing early: a wiring mistake found at the first request in production is the failure this feature exists to prevent. Second, ceremony: the design guide's test is the employee quickstart, which must stay free of tokens. Third, cost: `AsyncLocalStorage` and a scope per request are not free, and the guide says a feature an app does not select must not sit on its default request path.

Scopes 007 (providers) and 008 (modules) are designed from the same wiring rule. The engineer chose to give them their own specs and fix only the shared seams here, so this spec is buildable now.

On Bun 1.4.5, a probe on 2026-12-06 ran two `AsyncLocalStorage` contexts that both paused at one `await` and then resumed. Each read its own store, and code outside read `undefined`.

## Options considered

### Option 1: a typed builder with declared needs that computes `provide`

Bindings name their dependencies as a token list. `build()` checks the graph, creates singletons, and returns a plain record. Scopes are opened through a small contract in `http`.

**Pros**:

- The whole graph, including scoped and transient bindings, is checked before any factory runs.
- Modules and services never see the container, so W2 and W5 hold by construction.
- The built record is typed from the bindings, so the existing compile time check on `provide` keeps working.

**Cons**:

- `needs` repeats what the factory's parameters say.
- Typing the record forces a chained builder and a two call `token`.

### Option 2: a resolver callback container

Each factory receives a `get` function and asks for what it needs, as most JavaScript containers do. Cycles are found with a resolution stack while factories run.

**Pros**:

- Least to write, and familiar from other containers.
- A factory can decide at run time what to ask for.

**Cons**:

- Dependencies are unknown until a factory runs, so a cycle or a missing binding behind a scoped factory appears at the first request that needs it.
- The lifetime rule cannot be checked ahead of time either, which is the exact leak the scope must rule out.

### Option 3: no container object, only helper functions over a record

`provide` stays a hand written object, with small helpers such as `once(fn)` for lazy singletons, and scopes are a plain `Map` per request.

**Pros**:

- Nothing new to learn, and the smallest amount of code.
- Fully in line with "wiring is a function".

**Cons**:

- No graph exists, so there is nothing to check: FR-002's cycle detection and lifecycle order become the app author's job.
- Interface binding across a package line has no typed handle.

### Option 4: `createApp` owns the container

`createApp({ container, modules })`, and modules declare tokens as their needs.

**Pros**:

- One object to pass, and the kernel has direct access to scopes.

**Cons**:

- `core` would import `container`, and every module would learn tokens, which breaks W5 and the quickstart shape.
- Tests could no longer pass a plain `provide`.

## Rationale

Failing early decided the main choice. Only declared needs let `build()` see scoped and transient bindings without running them, and those are the bindings where a resolver container fails late. The repeated `needs` list is a small, visible cost paid once per binding, in the one file that holds the wiring.

Ceremony decided the output shape. Because `build()` returns the record `createApp` already takes, nothing downstream changes: the guard view, the compile time check on missing keys, module `setup`, and tests that pass fakes directly all keep working. The container is something `app.ts` may use, not something modules must know.

Cost decided the seam. The kernel learns about scopes through a three method contract in `http`, and only when `createApp` is given `scopes`. An app without it never imports `node:async_hooks` through Ala. The contract is structural, so neither `http` nor `core` imports `container`, and rule 24 of spec 0001 needs no exception.

The calls made while writing, each with its runner up:

- **`token<T>()(name)`**, over `token(name).as<T>()`. TypeScript has no partial inference of type arguments, so one call cannot take `T` by hand and infer the literal name. Type first reads like a declaration; `.as` reads like a cast.
- **A transient may not reach a scoped binding at all**, over letting such a transient quietly drop out of `provide`. The second would make the `provide` type lie. The need it serves, a fresh value per use inside one request, is covered by a scoped binding that returns a function.
- **A transient in `needs` gives a value, in `provide` a function.** A factory call is already the moment of use; `setup` runs once and its service decides when. Runner up: a function in both places, which is uniform but makes the common case of "my own instance" two steps.
- **`dispose` receives what `make` returned**, not the contract type, so an implementation's own `close()` is reachable without a cast. Runner up: capturing the value in a closure.
- **`scopeMetadataToken`**, so a scoped factory gets the metadata as a plain argument and stays testable without `AsyncLocalStorage`. Runner up: calling `scopeMetadata()` inside the factory, which works only inside `run`.
- **The scope is disposed before the response is returned**, over disposing in the background. Tests stay deterministic and shutdown cannot cut a dispose short. The cost is that a slow dispose delays that response.
- **A failed scope dispose goes to `console.error`**, the same sink the kernel uses today for an unknown handler error, over a new callback option. Scope 006 replaces both at once.
- **`ScopeOpener` gets no fake and no conformance suite.** It has one implementation and is not an infrastructure adapter. A stub in a kernel test is three lines.
- **The token shape is defined in both `http` and `container`**, over `http` importing the container's types. The engineer chose that `http` owns the contract and the container matches it by shape; a type test guards the match.
- **Graph check order is `missing`, `cycle`, `lifetime`**, so a message never describes a path through a binding that does not exist.

AdonisJS was compared as prior art. It keeps the Laravel concepts this spec also keeps (singleton and transient bindings, a resolver per request, swapping a binding in tests), and resolves classes through decorators and reflection metadata, which Ala does not adopt. This was written from memory and not checked against its current documentation, because the engineer chose no references.
