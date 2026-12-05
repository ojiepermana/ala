# 0003. Rationale

Decision record for [the core contracts spec](./index.md). `/develop` reads the index; this file explains why.

## Context

Scope 002 asks for the first contracts before any feature exists, and warns against designing them in the abstract: write the employee quickstart's code and five day two call sites first, and let those call sites choose the contracts. The danger in a Laravel inspired framework is porting the container, facades, and service provider classes as they are, so that a small module pays for machinery it does not use.

Three questions sit under that. How does a module service get the database handle, so a test can pass an isolated one? What does a handler return? Who matches routes, Ala or `Bun.serve`? The answers fix the shape of scopes 003, 004, 007, 008, 009, 010, and 012, so they are settled once here.

The requirements add hard edges: core must not depend on Elysia, every external integration must be replaceable, every adapter needs conformance tests, and dependency injection must be explicit. Spec 0001 left the tiers of `core`, `contracts`, and `http` provisional for this spec, and left the file pattern for fakes and suites open.

This run used decision mode `auto` (the agent flow default): each choice below is the recommended option, recorded with its reason.

## Call sites

The code an app author writes, as the design target. The quickstart code is in the index under Question 1. These five day two sites came next.

**A protected route.** The handler gets the signed in user through its context, put there by middleware. No global `auth()` call.

```ts
route.get("/me", { auth: "token" }, ({ user }) => ({ id: user.id, name: user.name }));
```

**A dispatched job.** The queue arrives in `setup` like the database. The job is a plain function that receives its own dependencies the same way.

```ts
setup({ db, queue }: { db: SQL; queue: Queue }) {
  const service = employeeService(db, queue); // create() calls queue.dispatch(sendWelcome, { employeeId })
  return { routes: employeeRoutes(service), jobs: [sendWelcome] };
}
```

**A sent mail.** `mailer.send({ to, subject, text })`, where `mailer` came from `setup`.

**A policy check.** A policy is a plain function over the user and the record: `authorize(user, employeePolicy.update, employee)` throws a 403 error when it returns false.

**A test that uses a fake.**

```ts
const mail = fakeMailer();
const app = createApp({ provide: { db: new SQL(":memory:"), mailer: mail, queue: syncQueue() }, modules: [employee] });
await app.fetch(new Request("http://test/employees", { method: "POST", body: '{"name":"Sam"}' }));
expect(mail.sent).toHaveLength(1);
```

Each contract the scope names, with the caller or boundary that needs it:

| Contract | Caller or replaceable boundary | Owner |
|---|---|---|
| Application (`HttpApp`, `createApp`) | A portless test calling `app.fetch`, and every engine | Here (`HttpApp`), 003 and 007 (`createApp`) |
| Engine (`HttpEngine`, `RunningServer`) | `bun ala serve` and app boot; Elysia as the second host | Here, thickened in 009 |
| Module (`defineModule`, `setup`) | The app author's `modules/employee/index.ts` | 008, first slice in 003 |
| Provider (a plain function) | App boot turning config into `provide` entries such as `{ db }` | 007 |
| Container | Binding a replaceable contract across a package line, and lifetimes | 004 |

What the six sites showed:

- Every piece of infrastructure enters through one door, the `setup` argument. None of the six needs a token, a facade, or a container call.
- The only contract every site shares is HTTP: an app that turns a `Request` into a `Response`, and something that serves it. The mail, queue, and policy contracts are needed only when scopes 032, 027, and 024 land, so they arrive then, each with its fake, rather than being guessed now.
- The fake test works because the test owns the fake object and passes it in. Nothing global is swapped.

## Options considered

### Wiring

**Option A: plain arguments from the module's setup function (chosen).** Setup receives a record of named values and passes them on.

- Pros: zero ceremony for a small module; a test passes fakes the same way the app passes real things; types flow from the setup parameter with no registry; it works in a single file executable because nothing is looked up by string at runtime.
- Cons: per request values cannot come through setup; a large app passes more arguments by hand until it opts into the container.

**Option B: container tokens everywhere.** Every service is bound to a token and resolved from the container, as in Laravel.

- Pros: familiar to Laravel developers; uniform.
- Cons: every internal function pays token boilerplate; tests must override bindings; the scope and the design guide both reject it for intra module code.

**Option C: ambient lookup through `AsyncLocalStorage` or a global app.** Services call `use(db)` or `app().db`.

- Pros: no arguments to pass.
- Cons: hidden dependencies, global state that breaks `test.concurrent`, and the static facade pattern the design guide rules out.

### Handler return

**Plain data or a raw `Response` (chosen).** Plain data is what a schema can check and OpenAPI can describe, and the `Response` escape hatch keeps streams and files simple. **A `Response` only** gives up the type checked response and the generated client. **An Ala response class** is a second HTTP object model, which fails the first "before adding weight" question.

### Route matching

**Ala's own matcher in the kernel (chosen).** One resolution path for `app.fetch` and every engine. **Compile to native `Bun.serve` routes** makes the server and a portless test resolve differently, ties the kernel to one engine, and native routes have no middleware or groups anyway. It stays open as a measured optimization under 009 and 038.

### Where the engine contract lives

**`http` at tier 1 (chosen).** `createApp` in `core` returns an `HttpApp`, so rule 9 puts the contract at tier 1 or lower. **A tier 0 `contracts` folder** would hold types for every capability in one place, which spec 0001 already rejected in favor of each capability exporting its own. **`http` at tier 2** would force `createApp` out of the root export or out of `core`.

## Rationale

The call sites decided this. Every one of them gets infrastructure through the setup argument, so making that the only door costs nothing for a small module, keeps tests honest, and leaves the container as an opt in for replaceable bindings rather than the price of entry. This is the "wiring is a function" rule from the design guide, made concrete enough that 004, 007, and 008 cannot drift into three abstractions.

The HTTP boundary is the only contract all six sites need now, so it is the only one built now. Making it two small interfaces of Web types is what makes the engine replaceable: Elysia, or any later host, implements `serve` and `stop` and never sees Ala's route table. Keeping matching inside `app.fetch` is what lets a portless test stand in for a server without any doubt about drift.

Shipping the native engine with a suite written against the contract alone meets the governance rule from day one and gives scope 009 a harness to grow rather than one to invent.

## Probe log

Run on Bun 1.4.5, macOS arm64, 2026-12-05, against `Bun.serve({ port: 0, hostname: "127.0.0.1", fetch })`:

| Probe | Result |
|---|---|
| `port: 0` | `server.url` was `http://127.0.0.1:57501/`, `server.port` 57501 |
| Request seen by `fetch` | Method, path, query, header, and body intact. `req instanceof Request` true, `"params" in req` false (no `routes` configured) |
| Response | Status `201` and a custom header reached the client |
| Handler throws | Status `500` with an HTML debug page (`<!doctype html>`), so the engine must catch errors itself |
| `server.stop()` with one request held open | The promise stayed pending while the request was held; a new connection got `ECONNREFUSED`; after release the held request got `200` and its body; then `stop()` resolved |
| `fetch` resolves to `{}` (not a `Response`) | Bun logs an error and answers `200` with a welcome page (cross check probe), so the engine treats it as a failure |
| `hostname` left out | `server.url` is `http://localhost:PORT/` while Bun binds all interfaces (cross check probe) |
| Taken port | `Bun.serve` throws a plain `Error` with `EADDRINUSE` (cross check probe) |
| `bun build --compile` of a file importing `bun:test` | Builds and runs; `describe` is a function but throws if called outside the test runner |

## Cross check

A read only cross check on another model (Sonnet 5.5, fresh context, no fork) reviewed the draft. It raised 15 gaps and soundness items and 5 nits, including a vendor name search that would have matched its own doc comments, non `Response` values passing as `200`, a streaming test that a buffering engine would pass, connection pooling traps in the stop test, an unenforced "domain must not depend on HTTP" after the tier change, and no proof that the suite can fail. Under decision mode `auto`, every recommended fix was applied: AC-1 and AC-4 to AC-8 tightened, rules E4 to E8, AC-10 with boundary rule 24, the suite self test, the outside view details, the exact `exports` entries, the `Handler` type, and three follow ups (client address, development hostname, W3 as a prototype). Not taken: an `onError` option on `ServeOptions` (the engine writes to `console.error` until scope 006 instead, which keeps the contract smaller).

