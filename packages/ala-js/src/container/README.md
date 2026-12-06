Tier: 1

# container

An optional, explicit dependency container: typed tokens, three lifetimes, and request scopes (spec 0005).

## Responsibility

Computes the `provide` record an app passes to `createApp`. You bind a typed token to a factory that lists the tokens it needs, and `build()` checks the whole graph, creates the singletons, and returns plain values. There is no reflection, no decorator, and no type metadata: a factory receives its arguments because its binding names them. Per request values live in a scope, which `createApp({ scopes })` opens for every matched request, and read only request metadata travels in `AsyncLocalStorage`. Modules and services never see a token or the container (spec 0003, rules W1 to W7): they read plain keys from their `setup` argument.

An app that does not import `ala-js/container` loads none of this. The root export `ala-js` does not export it again.

## Public API

Exported from the subpath `ala-js/container`:

- `token<T>()(name)`: makes a `Token<T, Name>`. The name is camelCase (`/^[a-z][A-Za-z0-9]*$/`), not `then` or `toJSON`, and becomes the key in `provide`. Identity is the object, not the name.
- `createContainer()`: a new, empty `ContainerBuilder`. Each call below returns the same builder with a wider type, so write wiring as one chain, or pass the builder through plain functions (`(c) => c.singleton(...)`).
  - `.singleton(Token, { needs?, make, dispose? })`: one instance per `build()`, created at build time; `make` may be async. In `provide` as the value.
  - `.transient(Token, { needs?, make })`: a fresh value on every use; no `dispose`. In `provide` as a function.
  - `.scoped(Token, { needs?, make, dispose? })`: one value per scope, made on first use. Never in `provide`.
  - `.override(Token, { needs?, make, dispose? })`: replaces a bound token's factory, needs, and dispose, keeping its lifetime and its place in the creation order. For tests and fakes.
  - `.build()`: resolves to a `BuiltContainer` `{ provide, scope(metadata?), stop() }`.
- `Scope`: `metadata` (frozen), `get(Token)`, `run(fn)`, `dispose()`.
- `scopeMetadata()`: the metadata of the scope whose `run` this code is inside, or `undefined`.
- `scopeMetadataToken`: a scoped token bound in every container; a scoped factory that lists it receives the metadata as a plain argument.
- `containerProvider(name, build)` (spec 0008): a provider for `bootApp` whose `setup` awaits `build(needs).build()`, adds the built `provide`, returns the built container as `scopes`, and stops it in its `stop`, at its place in the reverse provider order. A `ContainerError` from `build()` fails the boot as `Provider "<name>" failed during setup: ...` with the error as `cause`.
- `ContainerError` with a `code` (`ContainerErrorCode`), and the types `Token`, `Values`, `SingletonBinding`, `ScopedBinding`, `TransientBinding`, `ContainerBuilder`, `BuiltContainer`.

```ts
const Mailer = token<Mailer>()("mailer");
const built = await createContainer()
  .singleton(Mailer, { needs: [Config], make: (config) => smtpMailer(config), dispose: (m) => m.close() })
  .build();
const app = createApp({ provide: built.provide, scopes: built, modules: [orders] });

// Or, through bootApp (spec 0008):
const booted = await bootApp({
  logger,
  providers: [containerProvider("wiring", () => createContainer().singleton(Mailer, { make: () => smtpMailer() }))],
  modules: [orders],
});
```

Rules the signatures do not show:

- A factory gets its `needs` in list order: a singleton's instance, a fresh transient value, or the scope's scoped value.
- Singletons are created in `singleton()` call order, each after the singletons it reaches through its `needs` (also through a transient's needs). Dispose hooks run in reverse creation order, for `stop()` and for `scope.dispose()`. Both are safe to call twice, keep going past a failed hook, and throw one `AggregateError` (`N dispose hook(s) failed.`).
- `build()` checks the graph before any factory runs: a missing binding, a cycle, then a singleton or transient that reaches a scoped binding. Each message names the token or the full path. A failed factory disposes the singletons already made and rejects with `Building "x" failed.` and the original error as `cause`.
- Transient and scoped factories must be synchronous. A promise is a type error and, at run time, the `async` error.
- After `stop()`, `scope()`, a transient function from `provide`, and `get()` on an open scope throw `This container is stopped.` A scope opened earlier can still be disposed.
- Error messages carry token names only, never a bound value.

## Dependencies

- `core`: the `Provider` type only, for `containerProvider` (spec 0008). Both folders are tier 1.

Otherwise it imports only `node:async_hooks`. `core` and `http` never import this folder (boundary rule 25): `BuiltContainer` satisfies the `ScopeOpener` contract in `http` by shape, and `Token` matches `ScopeToken`.

## Contracts

None of its own. It implements `ScopeOpener` from `http` by shape, and a type test in `container.types.test.ts` pins that. `ScopeOpener` is a kernel seam with one real implementation, so there is no fake and no conformance suite. A test that wants a different value uses `override`, or skips the container and passes fakes in `provide`.

## Testing requirements

`container.test.ts` covers the three lifetimes, the creation and dispose order, every row of the errors table, `override`, the lifecycle hooks, stop and dispose states, and metadata across `await`. `container.types.test.ts` pins the typing with `@ts-expect-error` (a missing `provide` key, a wrong `make` argument, an async scoped or transient factory, a parameter with no `needs`), each paired with the run time behavior, so it passes under both `bun check` and `bun test`. `core/scopes.test.ts` covers the kernel integration, and `apps/reference/isolation.test.ts` proves two interleaved requests never see each other's scoped state.

## Compatibility policy

First sliced by spec 0005. Scopes 007 (providers) and 008 (modules) may add to the builder, not replace it. The error messages and codes are user facing; change them only with a changelog entry. Adding an optional member is a minor change; removing or narrowing one is breaking and needs a migration note.
