# 0004. Rationale

Decision record for [the walking skeleton spec](./index.md). `/develop` reads the index; this file explains why.

## Context

Scope 003 asks for one real thread through every layer, run from the reference app, before any subsystem is built out. Its Done when line names the segments: one boot command, config, one module, a service with its dependency passed in, a validated route, a consistent error, a clean stop on a signal, and a test with no port.

Each of those segments belongs to a later scope that has not been designed yet: configuration (005), lifecycle (007), modules (008), the kernel (009), routing (010), validation (012), and error handling (013). The skeleton cannot wait for seven specs, and it must not quietly decide them either. A first `/develop` run stopped for exactly this reason: the build would have had to invent a route API, a validator, an error body, a config source, a signal owner, and a boot command.

Spec 0003 already fixed the outer shape: an app is an object with `fetch`, the native engine serves it, a module's `setup` receives plain arguments, a handler returns plain data, and Ala's own matcher resolves routes. It also left one prototype to this scope: rule W3, which says a `provide` record that lacks a key a module needs should be a compile error.

The forces are these. `ala-js` may have no runtime dependency. The root export may only expose tier 0 and tier 1 folders. The reference app must use public subpaths only, the way an outside app would. The project default tier is GA and this scope is tagged Beta, so the result must be tested, not a throwaway. And the employee proof comes right after, so the skeleton should make that step a small swap, not a rewrite.

This run asked the repository owner each load bearing question. Every answer matched the recommended option, and the reasons are recorded below.

## Options considered

### The first route and its dependency

- **Employees with an in memory store (chosen).** `POST /employees` and `GET /employees/:id`, with the service receiving a store from `provide`. It proves a body, a route parameter, and a not found case, and the next step only swaps one argument. Con: `store.ts` is throwaway code.
- **POST only.** Thinnest, but no route parameter and no not found path are proven, and those shape the matcher and the error mapping.
- **A neutral demo route.** Keeps the employee module clean for later, but the thread would then prove a route nobody keeps.

### The route declaration API

- **Method helpers `get` and `post` returning plain records (chosen).** Plain functions, no builder state, and the handler's `body` type is inferred from the schema argument. A route stays a value that later tools can read. Con: one function per method, and `DELETE` needs a name that is not a reserved word.
- **One `route({...})` helper.** Very explicit and a single import, but wordier at every call site, and inference of the handler from sibling properties of one object is more fragile than inference across arguments.
- **A chained builder.** Familiar from other frameworks, but it adds a mutable object that scope 010 would have to keep, and it is the kind of ported pattern the design guide warns against.

### Where the helpers live

- **`ala-js/routing`, tier 2 (chosen).** Spec 0001 already maps route builders there. The record type and matcher stay in `http`, so `core` never imports a tier 2 folder. Con: a folder with two functions exists ahead of its owner scope.
- **`ala-js/http`.** One folder fewer, but scope 010 would then move the helpers or keep two homes.
- **The root export.** The shortest import, but it would pin the helpers into a tier 1 folder for good, and every `import "ala-js"` would carry the whole routing surface as it grows.

### The validator

- **Valibot in the reference app (chosen).** A small library that implements Standard Schema natively, used the way an outside app would use it. It proves the interface against a real vendor. Con: the first npm runtime dependency in the workspace, with its supply chain cost.
- **Zod in the app.** The best known library, and an equally valid proof. Larger, and the skeleton needs one object schema.
- **A hand written schema object.** No dependency, but nobody would write an app this way, so it proves less.
- **Ala's own schema helper now.** No dependency for the app, but it would settle a large part of scope 012 with no design pass.

### The error body

- **Problem details with an `errors` record (chosen).** RFC 9457 gives one envelope for every error, and the record keyed by field path lets a form read `errors.name` directly, which Laravel developers expect. Con: a record loses the global order of issues, and nested paths need a joining rule.
- **Problem details with an `errors` list.** Maps one to one to Standard Schema issues and keeps order, but a form has to search the list for its field.
- **The Laravel shape.** The most familiar to the target audience, but it is not a standard, and it gives no envelope for errors that are not validation.

### Config

- **A plain `loadConfig` in the app (chosen).** No new public API before scope 005 designs one, and the thread still loads and validates config once at boot. Con: the framework's own config segment is not exercised yet.
- **A first `ala-js/config` slice.** The thread would run through the framework, but the function's signature would be fixed before the config spec weighs files, secrets, and the application key.
- **No config.** Simplest, but the scope intent says the skeleton loads config.

`PORT` and `HOST` won over `APP_*` and `ALA_*` names because hosting platforms already set `PORT`, so a deploy needs no mapping.

### Who owns the stop signals

- **A `serve` helper in the root export (chosen).** One place owns the order (server first, then module hooks in reverse), and an app's `main.ts` stays a few lines. `createApp` stays free of process wide state. Con: it fixes a small part of scope 007's API early.
- **The app's `main.ts`.** No new API, but every app would copy the same shutdown code, and each copy can get the order wrong.
- **Inside `createApp`.** Nothing to call, but building an app in a test would register process wide listeners, which breaks rule W6.

A second signal exits at once, and no fixed timeout was added: the timeout value and its config belong to scope 007, and the engine's 10 second idle reset already bounds a silent request.

### The W3 typing

- **Types plus a runtime check (chosen).** The compile error is the promise of rule W3. The runtime message covers plain JavaScript callers and casts. Con: the inference across a module list is the hardest typing in the scope, and the guard view adds a `Proxy`.
- **Types only.** Less code, but a caller who bypasses the types gets a confusing error from inside `setup`.
- **Runtime only.** Simple, but it puts the promise of rule W3 off to scope 007.

The runtime check cannot know what a module needs from its types, because types are erased. Two ways exist to learn it: a declared list of keys on the module, or watching what `setup` reads. The declared list adds ceremony to every module and can drift from the real signature, so the guard view won.

## Rationale

The rule behind every choice is the same: take the smallest slice of the owning scope that makes the thread real, put it where that scope will later look for it, and write down what was borrowed. That is why the helpers sit in `routing` and not the root, why config stays in the app, and why `serve` has no timeout. The alternative, a skeleton made of local shortcuts, would have to be rewritten by each of those scopes, and the alternative on the other side, designing those scopes in full here, would repeat the mistake spec 0003 warned about: contracts designed without call sites.

Where a choice does reach into a later scope, it follows a standard or an earlier decision, so the later scope is unlikely to undo it. Problem details is a published standard. Standard Schema is already named in spec 0001. The route record is a plain value, which is what spec 0003 said the kernel matches. `PORT` is what platforms set.

Two details deserve a note. The kernel does not check the `content-type` of a JSON body, because the sample test in spec 0003 sends none, and the quickstart's first test should not fail on a header. And the `422` title `Validation failed` departs from what RFC 9457 suggests for `about:blank`; the owner chose the readable title, and scope 013 can make it regular by giving validation errors their own `type` address.

No landscape check was run on the web, and no references section was requested. The Valibot calls in the index (`v.object`, `v.pipe`, `v.string`, `v.trim`, `v.nonEmpty`) are from the 1.x line as known at writing time, and the build should confirm them against the installed version.
