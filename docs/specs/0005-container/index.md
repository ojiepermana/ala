# 0005. Container: typed tokens, three lifetimes, and request scopes

**Date**: 2026-12-06
**Status**: In Progress

## Summary

The container is a small, optional builder that computes the `provide` record an app already passes to `createApp`. You bind a typed token (a named handle for a contract) to a factory that lists what it needs, and `build()` checks the whole graph, creates the singletons, and returns plain values. Per request values live in a scope that a handler reads through `context.scope.get(Token)`, and read only request metadata travels in `AsyncLocalStorage` (Bun's store that follows one async call chain). An app that does not use the container loads none of it, and its requests pay one extra check.

## Requirements

This spec is linked to scope [004](../../scope/004-container.md). Its **Done when** line, FR-002, and rules W1 to W7 of [spec 0003](../0003-core-contracts/index.md#question-1-how-a-module-service-receives-infrastructure-the-wiring-rule) are the source of these criteria.

**User stories**:

- As an app author, I want to bind a contract to an implementation once, so that I can swap the implementation without touching the modules that use it.
- As an app author, I want startup to fail with a clear message when my wiring has a cycle, a missing piece, or a leak across requests, so that I never find it in production.
- As a handler author, I want a value that belongs to one request only, so that two requests running at the same time never see each other's state.
- As a quickstart user, I want none of this to exist until I ask for it.

**Acceptance criteria**:

- **AC-1 (tokens and the provide record)**: `token<T>()(name)` makes a typed token. `createContainer().singleton(Token, { needs, make })` binds it, and `await builder.build()` returns `{ provide, scope, stop }` where `provide` is a frozen record keyed by token name and typed from the bindings. Spreading it into `createApp({ provide })` satisfies a module whose `setup` reads that key, and a missing key is still a compile error. No decorator, reflection, or type metadata is used.
- **AC-2 (singleton)**: each singleton factory runs exactly once per `build()`, at build time, after everything in its `needs`, in an order that is the same on every run. A factory may return a promise, and `build()` awaits it before the next one starts. Two `build()` calls on one builder give two independent sets of values.
- **AC-3 (transient)**: the `provide` entry of a transient token is a function, and every call returns a fresh value. A factory that lists a transient token in `needs` receives its own fresh value, not the function.
- **AC-4 (scoped)**: `scope.get(Token)` for a scoped token creates the value on first use in that scope and returns the same value on later calls in the same scope. Another scope gets another value. Scoped tokens never appear in `provide`. A handler reads one through `context.scope.get(Token)`.
- **AC-5 (graph check)**: wiring mistakes fail with the exact messages in [Errors](#errors), each at the earliest point it can be known. `token()` throws on a name that breaks the name rule. A bind call throws on a token bound twice and on two tokens that share a name. `build()` validates the declared graph before any factory runs and rejects on a `needs` entry with no binding, a cycle (the message names the full path), and a singleton or transient that reaches a scoped binding directly or through others (the message names the path).
- **AC-6 (override)**: `builder.override(Token, binding)` replaces the factory, needs, and dispose of a token that is already bound and keeps its lifetime. It keeps the token's position in the creation order. Overriding a token that is not bound, overriding `scopeMetadataToken`, and giving a transient a `dispose` are errors. The graph check runs on the overridden graph.
- **AC-7 (lifecycle hooks)**: a binding's optional `dispose` receives the value its `make` returned. `stop()` disposes singletons in reverse creation order, and `scope.dispose()` disposes that scope's scoped values in reverse creation order. Both are safe to call twice. When a dispose fails, the remaining ones still run and the failures are thrown together as one `AggregateError`. When a factory fails during `build()`, the singletons already created are disposed in reverse before the error is thrown. Transient values are never disposed by the container.
- **AC-8 (request metadata)**: inside `scope.run(fn)`, `scopeMetadata()` returns the scope's metadata, a frozen copy of the record it was opened with, across every `await`. Outside any scope it returns `undefined`. Assigning to a field of the record throws. There is no function that sets or changes the record after the scope is open.
- **AC-9 (isolation proof)**: a test in the reference app sends two requests with distinct identities, holds both handlers at the same `await`, releases both, and proves that each request's scoped audit trail holds only its own entries and that `scopeMetadata()` read after the `await` returned its own identity.
- **AC-10 (kernel integration)**: `createApp({ scopes: built, ... })` opens one scope for each matched request, runs body validation and the handler inside `scope.run`, and disposes the scope after the handler settles, also when it throws. The default metadata is `{ requestId: crypto.randomUUID() }`, and `scopeMetadata(request)` on `createApp` replaces it. A failed scope dispose is written with `console.error` and does not change the response. `app.stop()` runs module stop hooks in reverse first, then `scopes.stop()`.
- **AC-11 (zero cost when unused)**: an app created without `scopes` behaves exactly as before this spec, its `context.scope.get()` throws the message in [Errors](#errors), and no file in `core` or `http` other than tests imports the `container` folder. A new boundary rule 25 makes `bun run boundaries` exit 1 on such an import, with a failing and a passing temp workspace test like every other rule.
- **AC-12 (sync outside singletons)**: a transient or scoped factory that returns a promise is a type error, and at run time it throws the message in [Errors](#errors) instead of handing out the promise. One case is caught only at run time: a token whose own type is a promise, such as `token<Promise<number>>()`. A binding with no `needs` whose `make` declares a parameter is a type error.
- **AC-13 (reference app)**: the reference app wires a singleton store behind a contract token, a transient id maker the store needs, and a scoped audit trail read in the `POST /employees` handler. It starts with one command, its existing tests still pass, and `app.stop()` disposes its singletons in reverse creation order.
- **AC-14 (packaging)**: `ala-js/container` is a public subpath with a folder `README.md` (`Tier: 1`, six package facts), and `bun run gate` and `bun run outside-view` pass.

## Decision

**Chosen option**: Option 1: a typed builder with declared needs that computes `provide`, plus a scope the kernel opens through a small contract.

The container is a builder in `ala-js/container` whose bindings declare their needs as a list of tokens, so `build()` can check the full graph before running anything and hand back plain values, while scoped values and request metadata are reached through one scope object that the HTTP kernel, and later the queue and CLI, open through the same function.

## Rationale

Reasoning and options: see [rationale.md](./rationale.md).

## Feature design

### Where the code lands

| Path | Holds |
|---|---|
| `packages/ala-js/src/container/token.ts` | `token`, `Token`, the name rule |
| `packages/ala-js/src/container/builder.ts` | `createContainer`, `ContainerBuilder`, `Binding` types |
| `packages/ala-js/src/container/graph.ts` | The graph check (internal) |
| `packages/ala-js/src/container/built.ts` | `build()` run time: singletons, scopes, stop (internal) |
| `packages/ala-js/src/container/context.ts` | The one `AsyncLocalStorage` instance (internal) and `scopeMetadata` |
| `packages/ala-js/src/container/errors.ts` | `ContainerError` |
| `packages/ala-js/src/container/index.ts`, `README.md` | Public surface, `Tier: 1`, Dependencies: none |
| `packages/ala-js/src/http/contracts.ts` | `ScopeToken`, `RequestScope`, `ScopeOpener` (new) |
| `packages/ala-js/src/http/kernel.ts`, `routes.ts` | Scope per request, `RouteContext.scope` |
| `packages/ala-js/src/core/app.ts` | The `scopes` and `scopeMetadata` options, stop order |
| `packages/ala-js/package.json` | The `./container` export, same three conditions as `./http` |
| `apps/reference/wiring.ts`, `audit.ts`, `app.ts`, `modules/employee/*` | The reference wiring |

`container` imports only `node:async_hooks`. `http` and `core` do not import `container`: the container satisfies the `http` contract by shape (its types line up without an import). The root export `ala-js` does not export the container again, so only an app that imports `ala-js/container` loads it.

### Data model

Nothing is persisted. The in memory state of one built container:

| Thing | Fields | Rules |
|---|---|---|
| Token | `name` (literal string), phantom type `T` | Identity is the object, not the name. Name matches `/^[a-z][A-Za-z0-9]*$/` and is not `then` or `toJSON` (the guard view in `createApp` skips those two keys). Names are unique in one builder. |
| Binding | `token`, `lifetime`, `needs` (ordered token list, may be empty), `make`, `dispose?` | One per token. `dispose` is not accepted on a transient binding. |
| Built container | singleton values by token, creation order list, `stopped` flag | Created by `build()`. `build()` copies the bindings at the moment it is called, before its first `await`. A bind or `override` call made after that moment affects only later `build()` calls. |
| Scope | frozen `metadata`, scoped values by token, creation order list, `disposed` flag | Belongs to one built container. |

**State transitions**:

- Built container: `running` → `stopped` (set at the start of `stop()`). In `stopped`, `scope()` throws `stopped`, every transient function in `provide` throws `stopped`, and `get()` on a scope that is still open throws `stopped`. `stop()` again returns the same promise.
- Scope: `open` → `disposed` (set at the start of `dispose()`). In `disposed`, `get()` and `run()` throw `disposed`. `dispose()` again returns the same promise.
- `stop()` neither disposes nor waits for open scopes, so a leaked scope cannot hang shutdown. `dispose()` on a scope still works after `stop()` and runs that scope's hooks. `serve` already stops the listener and waits for requests in flight before `app.stop()`; a caller that stops an app while it still drives `app.fetch` by hand gets `stopped` from any later `scope.get()`.

### Public surface: `ala-js/container`

```ts
/** A typed handle for a contract. `"~type"` is never set; it only carries T. */
export interface Token<T, Name extends string = string> {
  readonly name: Name;
  readonly "~type"?: T;
}

/** Two calls because TypeScript cannot infer Name while T is given by hand. */
export function token<T>(): <const Name extends string>(name: Name) => Token<T, Name>;

/** Exported, because public signatures reach it. With `needs` left out, Needs is `[]`, so `make` takes no parameters. */
export type Values<Needs extends readonly Token<unknown>[]> = {
  readonly [K in keyof Needs]: Needs[K] extends Token<infer V> ? V : never;
};

/** `Made` is what `make` returns: the implementation, which may be wider than the contract T. */
export interface SingletonBinding<T, Needs extends readonly Token<unknown>[], Made extends T> {
  readonly needs?: Needs;
  readonly make: (...values: Values<Needs>) => Made | Promise<Made>;
  readonly dispose?: (value: Made) => void | Promise<void>;
}
export interface ScopedBinding<T, Needs extends readonly Token<unknown>[], Made extends T> {
  readonly needs?: Needs;
  readonly make: (...values: Values<Needs>) => Made; // a promise here is a type error
  readonly dispose?: (value: Made) => void | Promise<void>;
}
export interface TransientBinding<T, Needs extends readonly Token<unknown>[]> {
  readonly needs?: Needs;
  readonly make: (...values: Values<Needs>) => T; // a promise here is a type error
}

export interface ContainerBuilder<Provide extends object> {
  singleton<T, Name extends string, const Needs extends readonly Token<unknown>[], Made extends T>(
    token: Token<T, Name>, binding: SingletonBinding<T, Needs, Made>,
  ): ContainerBuilder<Provide & { readonly [K in Name]: T }>;
  transient<T, Name extends string, const Needs extends readonly Token<unknown>[]>(
    token: Token<T, Name>, binding: TransientBinding<T, Needs>,
  ): ContainerBuilder<Provide & { readonly [K in Name]: () => T }>;
  scoped<T, Name extends string, const Needs extends readonly Token<unknown>[], Made extends T>(
    token: Token<T, Name>, binding: ScopedBinding<T, Needs, Made>,
  ): ContainerBuilder<Provide>;
  /** The builder's type does not record lifetimes, so the binding is loose here and checked at run time. */
  override<T, const Needs extends readonly Token<unknown>[], Made extends T>(
    token: Token<T>,
    binding: {
      readonly needs?: Needs;
      readonly make: (...values: Values<Needs>) => Made | Promise<Made>;
      readonly dispose?: (value: Made) => void | Promise<void>;
    },
  ): ContainerBuilder<Provide>;
  build(): Promise<BuiltContainer<Provide>>;
}

export function createContainer(): ContainerBuilder<{}>;

export interface Scope {
  readonly metadata: Readonly<Record<string, unknown>>;
  get<T>(token: Token<T>): T;
  /** Runs fn with this scope's metadata readable through scopeMetadata(). Returns what fn returns. */
  run<R>(fn: () => R): R;
  dispose(): Promise<void>;
}

export interface BuiltContainer<Provide extends object> {
  readonly provide: Readonly<Provide>;
  scope(metadata?: Readonly<Record<string, unknown>>): Scope; // default {}
  stop(): Promise<void>;
}

/** The metadata of the scope whose run() this code is inside, or undefined. */
export function scopeMetadata(): Readonly<Record<string, unknown>> | undefined;

/** Scoped, bound in every container. Lets a scoped factory receive the metadata as a plain argument. */
export const scopeMetadataToken: Token<Readonly<Record<string, unknown>>, "scopeMetadata">;

export class ContainerError extends Error {
  readonly code: "name" | "duplicate" | "reserved" | "binding" | "unbound" | "missing" | "cycle"
    | "lifetime" | "async" | "build" | "disposed" | "stopped";
}
```

How the exact generics are spelled (for example how the promise return is excluded) is a local detail for the build, as long as AC-1, AC-3, and AC-12 hold in a `*.types.test.ts` file. Every type a public signature reaches is exported from `ala-js/container` (rule 10 of spec 0001): `Token`, `Values`, the three binding types, `ContainerBuilder`, `BuiltContainer`, `Scope`, and `ContainerError`. The builder methods return the same builder object with a wider type; the call site must keep the returned value, which is why wiring is written as one chain.

Behavior the signatures do not show:

- **`needs` into a factory.** A singleton token gives the instance. A transient token gives a fresh value made for this one factory call. A scoped token gives that scope's value. Arguments arrive in `needs` order.
- **`scope.get(Token)`.** Singleton: the instance. Transient: a fresh value on every call. Scoped: created on first use, then cached. `scopeMetadataToken`: the scope's frozen metadata. A token with no binding throws `unbound`.
- **Creation order.** `build()` walks the singletons in the order of their `singleton()` calls. Before it creates one, it first creates each singleton in its `needs` that does not exist yet, in `needs` order, going as deep as needed (a need on a transient is followed into that transient's needs). So for A (needs C), B, C bound in that order, the creation order is C, A, B. An overridden token keeps the position of its first `singleton()` call. Factories run one at a time.
- **An override at run time.** `override` keeps the lifetime of the first binding. A `dispose` on a transient throws `binding`, at the `override` call, as it does for a `transient()` call written in plain JavaScript. An async `make` on a transient or scoped token is caught by the `async` check when the factory runs.
- **Dispose runs in context.** `scope.dispose()` runs its hooks inside that scope's own `run`, so a hook that calls `scopeMetadata()` still sees the metadata.
- **A dropped promise.** When a transient or scoped factory returns a promise, the container attaches an empty `catch` to it before throwing `async`, so a later rejection is not reported as unhandled.
- **Metadata.** `scope(metadata)` stores `Object.freeze({ ...metadata })`. The freeze is shallow, so put only primitive values in it.
- **A fresh value per use inside one request** is a scoped binding whose value is a function, for example `scoped(NewCommand, { needs: [AuditTrail], make: (trail) => () => command(trail) })`. That is why a transient may not reach a scoped binding: transients are always safe to expose in `provide`.
- **`scopeMetadataToken`** cannot be bound or overridden by the app (`reserved`).

### Errors

Every error the container throws is a `ContainerError` with these exact messages. `"x"` stands for a token name, and a path is names joined by ` -> `.

| Code | Thrown by | Message |
|---|---|---|
| `name` | `token()` | `Token name "x" is not allowed. Use a camelCase name such as "mailer"; "then" and "toJSON" are reserved.` |
| `duplicate` | `singleton`, `transient`, `scoped` | `Token "x" is already bound. Use override() to replace a binding.` or, for another token object with the same name, `Two different tokens are named "x".` |
| `reserved` | the bind calls, `override` | `Token "scopeMetadata" is built in and cannot be bound or overridden.` |
| `binding` | `transient`, `override` | `Transient "x" cannot have a dispose hook. The container does not track transient values.` |
| `unbound` | `override`, `scope.get` | `No binding for token "x".` |
| `missing` | `build` | `"x" needs "y", but no binding for "y" exists.` |
| `cycle` | `build` | `Circular dependency: a -> b -> a.` |
| `lifetime` | `build` | `Singleton "a" reaches scoped "c" through a -> b -> c. Only a scoped binding may need a scoped binding.` (the first word is `Transient` for a transient) |
| `async` | `scope.get`, a `provide` function, `build` | `Scoped "x" returned a promise. Only singleton factories may be async.` (or `Transient`) |
| `build` | `build` | `Building "x" failed.` where `x` is always the singleton being created. `cause` is the original error: what its factory threw, or what a transient made for it threw, including an `async` error. |
| `disposed` | `scope.get`, `scope.run` | `This scope is disposed.` |
| `stopped` | `scope`, `scope.get`, a `provide` function | `This container is stopped.` |

The three graph checks in `build()` run in this order: `missing`, then `cycle`, then `lifetime`. When cleanup after a `build` failure also fails, `build()` throws an `AggregateError` whose first error is the `ContainerError` and whose message is `Building "x" failed, and cleanup failed too.` `stop()` and `scope.dispose()` throw `AggregateError` with the message `N dispose hook(s) failed.`

A factory error inside `scope.get` or a `provide` function is thrown as is, not wrapped.

### The kernel seam: `ala-js/http`

```ts
// http/contracts.ts
export interface ScopeToken<T> {
  readonly name: string;
  readonly "~type"?: T;
}
export interface RequestScope {
  get<T>(token: ScopeToken<T>): T;
  run<R>(fn: () => R): R;
  dispose(): Promise<void>;
}
/** What createApp needs to give each request a scope. BuiltContainer satisfies it by shape. */
export interface ScopeOpener {
  scope(metadata: Readonly<Record<string, unknown>>): RequestScope;
  stop?(): Promise<void>;
}

// http/routes.ts: RouteContext gains one field
readonly scope: RequestScope;

// http/kernel.ts
export function createKernel(
  routes: readonly Route[],
  options?: {
    readonly scopes?: ScopeOpener | undefined;
    readonly scopeMetadata?: ((request: Request) => Record<string, unknown>) | undefined;
  },
): HttpApp;

// core/app.ts: CreateAppOptions gains the same two optional fields and passes them through
```

One matched request with `scopes` set:

1. Match the route and decode the params as today. A `404`, `405`, or bad param `400` opens no scope.
2. Without a `scopeMetadata` option, `metadata = { requestId: crypto.randomUUID() }`. With one, `metadata = options.scopeMetadata(request)`, and the kernel throws `TypeError("scopeMetadata must return a plain object.")` unless the result is an object whose prototype is `Object.prototype` or `null` (so `null`, a promise, an array, and a primitive all fail; there is no silent fallback to the default). Then `scope = scopes.scope(metadata)`.
3. `await scope.run(() => handle(route, request, params, scope))`. Body validation and the handler run inside it. A thrown error is mapped to a response exactly as today.
4. `await scope.dispose()`. If it rejects, `console.error(error)` and continue.
5. Return the response from step 3.

A throw in step 2 (the `TypeError`, or `stopped`) is mapped like a handler error, so it answers `500`. Without `scopes`, steps 2 and 4 do not exist and `context.scope` is one shared object whose `get` and `run` throw `Error("This app has no scopes. Pass a built container as scopes to createApp.")` and whose `dispose` resolves.

The scope is disposed when the handler settles, not when a streamed body ends. A handler that returns a stream must read what it needs from the scope before it returns. Scope 009 revisits this with streaming.

`app.stop()` runs module stop hooks in reverse, then `scopes.stop?.()`. If anything failed it throws one flat `AggregateError` with the message `N stop hook(s) failed.`: its `errors` are the module hook failures in the order they ran, followed by the `errors` of the container's own `AggregateError` (or the thrown value itself when it is not an `AggregateError`). This replaces today's text `N module stop hook(s) failed.`, so the one test in `core/app.test.ts` that asserts it changes with it.

`http/index.ts` exports `ScopeToken`, `RequestScope`, and `ScopeOpener`.

`ScopeOpener` is a kernel seam with one real implementation, not an infrastructure adapter contract, so it gets no fake and no conformance suite. A type test in `core` pins that `BuiltContainer` is assignable to `ScopeOpener` and `Token<T>` to `ScopeToken<T>`.

### Seams for scopes 007 and 008

These are fixed here so the three scopes stay one design. 007 and 008 may add to them, not replace them.

- **S1. The container fills `provide`, nothing else.** Modules, `setup`, and services never see a token, the builder, or the built container (W2, W5). Only route handlers see `context.scope`.
- **S2. Build comes before `createApp`.** Anything async at boot happens in `await builder.build()`. `createApp` stays synchronous.
- **S3. The builder can be passed through plain functions.** Wiring split across files is a function from builder to builder (`(c) => c.singleton(...)`), composed by plain calls. This does not define a provider. W4 already says a provider maps what it needs to the named values it adds, and scope 007 decides its shape and how, or whether, it meets the builder. Update from [spec 0008](../0008-application-lifecycle-and-providers/index.md): a provider is a `defineProvider` record, and the container joins through `containerProvider`.
- **S4. One shutdown path.** `app.stop()` is the only stop a caller needs: modules in reverse, then the container. Scope 007 places provider stop hooks between those two. Update from [spec 0008](../0008-application-lifecycle-and-providers/index.md): under `bootApp` the container is one provider, so its stop runs at its place in the reverse provider order.
- **S5. Scopes are not HTTP only.** The queue (027) and the CLI (014) call `built.scope(metadata).run(...)` and `dispose()` themselves. A job never inherits a request's scope.
- **S6. Module `exports` and `uses` (008) are untouched.** A module that needs a bound value names its plain key in its `setup` argument, exactly as with a hand written `provide`.

### The reference app

```ts
// apps/reference/audit.ts (imports nothing from modules)
export interface AuditEntry { readonly action: string; readonly seenRequestId: string | undefined }
export interface AuditLog { write(requestId: string, entries: readonly AuditEntry[]): void; close(): void }
export interface AuditTrail { record(action: string): void; flush(): void }
export function memoryAuditLog(): AuditLog & { readonly trails: ReadonlyMap<string, readonly AuditEntry[]>; readonly closed: boolean };
export function auditTrail(requestId: string, log: AuditLog): AuditTrail;
export const AuditLogToken = token<AuditLog>()("auditLog");
export const AuditTrailToken = token<AuditTrail>()("auditTrail");

// apps/reference/wiring.ts
export const IdMaker = token<() => number>()("idMaker");
export const Employees = token<EmployeeStore>()("employees");
export function wiring() {
  return createContainer()
    .transient(IdMaker, { make: () => { let next = 1; return () => next++; } })
    .singleton(Employees, { needs: [IdMaker], make: (nextId) => memoryEmployeeStore(nextId), dispose: (store) => store.close() })
    .singleton(AuditLogToken, { make: () => memoryAuditLog(), dispose: (log) => log.close() })
    .scoped(AuditTrailToken, {
      needs: [scopeMetadataToken, AuditLogToken],
      make: (metadata, log) => auditTrail(String(metadata.requestId), log),
      dispose: (trail) => trail.flush(),
    });
}

// apps/reference/app.ts
export async function createReferenceApp(options?: {
  readonly configure?: (builder: ReturnType<typeof wiring>) => ReturnType<typeof wiring>;
  readonly scopeMetadata?: (request: Request) => Record<string, unknown>;
}): Promise<App>;
export const app = await createReferenceApp();
```

- `memoryEmployeeStore(nextId?)` takes an optional id maker and returns the store plus `close()`, which empties it. Without the argument it counts from 1 as it does today, so the existing `app.test.ts`, which calls it with no argument, keeps passing unchanged.
- `auditTrail.record(action)` reads `const id = scopeMetadata()?.requestId` and appends `{ action, seenRequestId: id === undefined ? undefined : String(id) }`. `flush()` calls `log.write(requestId, entries)` once.
- The `POST /employees` handler becomes: read `scope.get(AuditTrailToken)`, `record("employee.create.started")`, `await service.create(body.name)`, `record("employee.created")`, return the employee. `employeeRoutes(service)` keeps its signature and imports the token from `../../audit.ts`.
- The employee module's `setup` is unchanged: it still reads `{ employees }`.
- `createReferenceApp` builds `configure(wiring())`, then `createApp({ provide: built.provide, scopes: built, scopeMetadata: options?.scopeMetadata, modules: [employee] })`. `main.ts` is unchanged apart from importing the now awaited `app`.

### Value sourcing

| Action | Value | Source |
|---|---|---|
| `build()` | Each key of `provide` | The `name` of the bound singleton or transient token |
| `build()` | Singleton creation order | The declared `needs` graph, ties by `singleton()` call order |
| A factory call | Its arguments | The bindings of its `needs`, in list order |
| `scope(metadata)` | The frozen metadata | The caller's argument, default `{}` |
| Kernel, per request | The metadata | `scopeMetadata(request)` from `createApp` when given, else `{ requestId: crypto.randomUUID() }`. No request header is read. |
| `scopeMetadata()` | The record | The store of the container's one `AsyncLocalStorage`, set by `scope.run` |
| `scopeMetadataToken` in `needs` | The record | The `metadata` field of the scope doing the resolve |
| Error messages | Names and paths | Token names only. No bound value is ever printed. |
| Reference audit trail | `requestId` | `String(metadata.requestId)` through `scopeMetadataToken` |
| Reference audit entry | `seenRequestId` | `scopeMetadata()?.requestId` at the moment `record` runs, as a string, or `undefined` when there is none |
| `app.stop()` | The error list | Module hook failures in run order, then the container's dispose failures, flattened |
| Isolation test | The two identities | A test only `scopeMetadata` function that reads the `x-test-id` header the test sets |
| Kernel | Where a failed scope dispose is reported | `console.error`, the same place the kernel reports an unknown handler error today |

### Key invariants

- A factory runs only as a result of `build()`, a `provide` function call, or `scope.get()`. Binding and the graph check run no user code.
- After a successful `build()`, no cycle, no missing binding, and no singleton or transient that reaches a scoped binding exists.
- A scoped value is never stored outside its scope, and a scope never reads another scope's values.
- The metadata record is frozen before anyone can read it, and no API changes it.
- `core` and `http` never import `container` outside tests (boundary rule 25).
- An app without `scopes` runs no `AsyncLocalStorage` and adds one `undefined` check per request.

### Security model

There are no roles here; the surface is in process. The risks are cross request leaks and information in errors.

- Isolation rests on two things: the lifetime rule in the graph check (a longer lived value cannot hold a scoped one) and one scope object per request. AC-9 proves both under interleaving.
- The default request identity is random and made on the server. Trusting a client header is left to scopes 013 and 030.
- Metadata is read only and should hold identifiers, not secrets, because any code in the call chain can read it.
- Error messages carry token names and paths only.

No new configuration, environment variable, or credential is needed.

### Critical test scenarios

- Happy path: bind three lifetimes, build, pass `provide` to `createApp`, and serve a request whose handler reads a scoped value. Verifies **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-10**.
- Typing: a missing `provide` key, a wrong `make` argument type, and an async scoped factory each fail `bun check` under `@ts-expect-error`, paired with the run time message. Verifies **AC-1**, **AC-12**.
- Graph: each row of the errors table for `missing`, `cycle` (two and three nodes, and a self need), `lifetime` (direct, and through a transient), `duplicate`, and `name`, each asserting that a spy factory was never called. Verifies **AC-5**.
- Override: a fake replaces a singleton and a scoped binding; overriding an unbound token throws. Verifies **AC-6**.
- Order: A (needs C), B, C bound in that order are created as C, A, B and disposed as B, A, C; an override of A keeps that order. Verifies **AC-2**, **AC-6**, **AC-7**.
- Lifecycle: dispose order for singletons and for scoped values, double `stop()`, one failing dispose among three, and a failing third factory that disposes the first two. Verifies **AC-7**.
- Metadata: `scopeMetadata()` inside `run` across an `await`, outside, in nested scopes, and an assignment that throws. Verifies **AC-8**.
- Isolation: the two request test in `apps/reference/isolation.test.ts`. It overrides `Employees` with a store whose `insert` waits on a gate and reports when both calls have arrived, and overrides `AuditLogToken` with a log the test holds. Verifies **AC-9**.
- Kernel failures: a handler that throws still disposes its scope; a scope dispose that rejects leaves the response as it was; a request after `app.stop()` answers `500`; `app.stop()` runs module hooks before the container. Verifies **AC-10**.
- Unused: an app without `scopes` passes every existing kernel test, and `context.scope.get()` throws the documented message. Rule 25 has its failing and passing temp workspace tests. Verifies **AC-11**.
- After stop: a transient function from `provide` and `get()` on a scope opened earlier both throw `stopped`, that scope's `dispose()` still runs its hooks, and `run()` on a disposed scope throws `disposed`. Verifies **AC-7**.
- Metadata function: a `scopeMetadata` that returns `null`, a promise, or a string answers `500`. Verifies **AC-10**.
- Reference app: boot, `POST` then `GET`, stop, and assert the dispose order (audit log, then store). Verifies **AC-13**.

## Build plan

Ordered as a tracer bullet: one thin thread from a token to a served request first, then each part is thickened.

1. Add the `container` folder, the `./container` export, `token`, `singleton` with `needs`, and `build()` returning `provide`. Move the reference app's `employees` value behind the `Employees` token through `wiring.ts` and `createReferenceApp`. Satisfies **AC-1**, **AC-2**, **AC-13** (first slice).
2. Add `ScopeToken`, `RequestScope`, and `ScopeOpener` to `http`, `RouteContext.scope`, the kernel flow, and the `scopes` and `scopeMetadata` options on `createApp`. Add `scoped`, `scope()`, `get`, `run`, `scopeMetadata()`, and `scopeMetadataToken`. Serve one request that reads a scoped value. Satisfies **AC-4**, **AC-8**, **AC-10** (open and run), **AC-11**.
3. Add `transient`, in `provide` and in `needs`. Satisfies **AC-3**.
4. Add the graph check and `ContainerError` with the full errors table. Satisfies **AC-5**, **AC-12**.
5. Add boundary rule 25 to `scripts/boundaries/rules.ts` with its temp workspace tests, and its row to the rule tables in specs 0001 and 0002. Satisfies **AC-11**.
6. Add `dispose`, `stop()`, `scope.dispose()`, build failure cleanup, the kernel's dispose step, and the `app.stop()` order. Satisfies **AC-7**, **AC-10** (dispose and stop).
7. Add `override`. Satisfies **AC-6**.
8. Finish the reference app: `audit.ts`, the id maker, the audit trail in the `POST` handler, and `isolation.test.ts`. Satisfies **AC-9**, **AC-13**.
9. Write `src/container/README.md`, update the `core` and `http` READMEs and the package README, add the `AsyncLocalStorage` isolation finding to the Bun behaviors table in `docs/js-bun-idioms.md`, and run `bun run gate` and `bun run outside-view`. Satisfies **AC-14**.

## Consequences

**Positive**:

- Wiring mistakes (cycles, missing pieces, a leak across requests) stop startup with a message that names the path, before any factory has run.
- Modules and services stay plain. A test can skip the container and pass fakes in `provide`, or keep it and use `override`.
- The quickstart app is unchanged and loads no container code.
- The queue and CLI get scopes later without changing the container.

**Negative / tradeoffs**:

- `token<T>()(name)` needs two calls, because TypeScript cannot infer the name while the type is given by hand.
- Wiring must be one chain, since each builder call returns a wider type. Splitting it across files means passing the builder through functions (seam S3).
- `needs` repeats what `make`'s parameters already say. That is the price of checking the graph without running code.
- `scope.get()` of an unbound token fails at the first request that reaches it, not at build, because handlers do not declare what they read.
- `http` and `container` each define the token shape. A type test keeps them aligned.
- Scoped and transient factories cannot be async. A per request resource that needs async setup must be a scoped object that holds a lazy promise.
- The reference app's `app.ts` now uses a top level `await`, so importing it runs the build (it still opens no port and reads no environment variable).
- A scope ends when the handler settles, so a streamed body cannot use scoped values after that.
- A failed scope dispose is only visible on `console.error` until logging (006) lands.
- `override` is loosely typed, because the builder's type does not record lifetimes. A wrong shape is caught at run time, not by `bun check`.
- Stopping the container does not wait for open scopes. Outside `serve`, a request still running at that moment fails with `stopped` on its next `scope.get()`.
- The `app.stop()` error message changes from `N module stop hook(s) failed.` to `N stop hook(s) failed.`

**Neutral**:

- `RouteContext` gains `scope`. Existing handlers are not affected.
- `createKernel` gains an optional second argument.
- The container's `AsyncLocalStorage` instance is module level. It holds no state of its own, and two apps in one process stay separate because each `run` sets its own store.

## Follow-up

- [x] Scope 007: name the provider shape from seam S3, order providers, and place provider stop hooks between module hooks and the container in `app.stop()`. Decided in [spec 0008](../0008-application-lifecycle-and-providers/index.md).
- [ ] Scope 008: confirm that the guard view and `uses` work unchanged with a container built `provide`.
- [ ] Scope 006 and 013: replace the kernel's `console.error` for a failed scope dispose, and decide correlation headers on top of `requestId`.
- [ ] Scope 009: decide whether a scope should live until a streamed body ends.
- [ ] Scope 010: once routes can declare options, consider letting a route declare the scoped tokens it reads so an unbound token fails at boot.
- [ ] Scope 020: add the signed in actor to the scope metadata.
- [ ] Scopes 014 and 027: open a fresh scope for each command and each job (seam S5).
- [ ] Scope 034: build test helpers on `override` instead of a second mechanism.
- [ ] Scope 038: measure a request with and without `scopes`, and set the budget for `AsyncLocalStorage`.
