Tier: 2

# routing

The helpers that declare routes as plain records.

## Responsibility

Turns a method, a path, an optional body schema, and a handler into a `Route` record that the kernel in `http` serves. The helpers keep the handler's context type at the call site: `params` is typed from the `:name` segments of the path, and `body` from the schema's output. Scope 010 thickens this folder with the other methods, names, groups, and middleware.

## Public API

Exported from the subpath `ala-js/routing`:

- `get(path, handler)`: a `GET` route.
- `post(path, handler)`: a `POST` route with no body schema.
- `post(path, { body, status }, handler)`: a `POST` route whose JSON body is checked by `body`, any Standard Schema validator, before `handler` runs. `status` sets the status for plain data results.
- `BodyRouteOptions` (type): the options object above.

You may write `import * as route from "ala-js/routing"` and then `route.post(...)`.

## Dependencies

- `http`: the route record type its helpers return.

## Contracts

None of its own. The helpers return the `Route` record defined in `http`.

## Testing requirements

`methods.test.ts` checks the records each helper returns and that a malformed call throws. The kernel tests in `http` cover how records are served.

## Compatibility policy

The helper signatures are public API. Adding an option is a minor change; removing or renaming one is breaking and needs a migration note. Scope 010 may still change them before the first release.
