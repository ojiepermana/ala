# JavaScript and Bun design guide

Ala borrows Laravel's ability to get a feature into production, not its object model. A JavaScript developer should be able to read an employee route, follow its imports, run its test, and change its response without first learning the container. Use the [employee quickstart](./quickstart.md) as the example when a design choice is hard to judge.

## What belongs where

| Start here | Use it for | What Ala adds |
|---|---|---|
| JavaScript and Web standards | ES modules, functions, promises, `Request`, `Response`, `Headers`, `ReadableStream`, `AbortSignal` | Routing, validated input, error mapping and request context. No second HTTP object model. |
| Bun | Serving HTTP, parameterized SQL, files, password hashing and `bun test` | A replaceable engine or infrastructure adapter where the application needs a contract. No wrapper just to rename a native method. |
| Application or module | Business rules, policy functions, mapping records to public data | Explicit module exports. Domain code knows nothing about HTTP; application code knows nothing about database drivers. |
| An optional adapter or integration | Vendor protocols, a query builder, SDK generation, Angular or telemetry | A documented way to enable it. An API app that does not select it does not install its optional runtime dependencies, import it at boot or contact its service. |

Check the official Bun docs for the minimum supported version (the PRD targets 1.4+) and exercise the behavior on that version before depending on it. Start with [HTTP](https://bun.com/docs/runtime/http/routing), [SQL](https://bun.com/docs/runtime/sql) and [Bun Test](https://bun.com/docs/test). A native primitive is not a full protocol implementation: use a maintained implementation behind an adapter when that capability is missing, especially for identity protocols.

## Public API decisions

* **Functions first, classes when useful.** A plain `async` handler and a constructor injected controller use the same route, schema and middleware contract. Neither needs decorators, reflection, inheritance or a global facade. Keep container lookups in the code that wires the app. A TypeScript interface is erased at runtime: bind a typed runtime token to an explicit factory and pass the dependency to its consumer.
* **A request has a lifetime.** At the HTTP boundary, `await app.fetch(request)` returns a standard `Response`, in a server or in a test. Preserve streaming and cancellation there. Share pools and immutable config across the app, not the current user, tenant or transaction. Test two distinct contexts that both pause at an `await` before either resumes. A job starts a fresh scope; it does not inherit a live request.
* **A schema describes the wire, not the database.** Declare input and public response schemas once each. Infer handler types and generate OpenAPI and the plain TypeScript SDK from them. Map a record to its public fields explicitly. A custom business rule that OpenAPI cannot express stays a runtime check; do not advertise a guarantee the schema cannot represent.
* **SQL is a supported first choice.** Use parameterized native SQL in infrastructure. A record is data, not an object required to save itself. Kysely, controllers, resources and named route resolvers are available when they pay for themselves. Portability covers tested contract behavior and the reference app, not arbitrary SQL dialects.
* **Enforce boundaries, not empty folders.** Keep Domain, Application, Infrastructure and Presentation responsibilities separate. Have the generator create files that the selected feature actually uses. One business module consumes another's public exports, never its internal repository.

## Before adding weight

Use these questions in a spec or PR that introduces a dependency, public abstraction, package, or cost on the default request path. A small change that adds none of these needs no separate report.

1. **Which real problem does it solve?** Show a call site or failing example in the reference app, or name the PRD requirement and its acceptance test. Compare it with the simplest version using an import, function, Web API or Bun API. Familiarity of a Laravel name alone is not evidence.
2. **Who pays for it?** Name the consumers and distinguish runtime from development or build tooling. If only one adapter needs it, keep it there. Check the generated API app's installed dependency tree and startup with the option disabled. The workspace package list is a map of responsibilities, not a list of mandatory installs.
3. **What does it cost?** For a new runtime dependency, record the change in direct and transitive runtime dependencies. For a change on the default execution path, compare like workloads on the same Bun version and machine (startup, memory, or request latency as appropriate). Set the relevant budget in the spec before accepting the change; [scope 038](./scope/038-performance-benchmarking.md) owns the repeatable benchmarks. Do not trade safety or correctness for a smaller number.
4. **How do we know we can replace or remove it?** For an adapter, run the shared contract tests independently of its vendor API. For a new package, name its public API, dependencies, tests and compatibility promise. Record major choices and exceptions with their evidence and alternatives in an ADR. If there is no consumer or no advantage over the simpler version, leave it out for now.

For example, a second response class that only forwards `status`, `headers` and `body` fails the first question. A mapper that keeps an internal employee field out of both the JSON response and the client contract earns its place and can start as a function.
