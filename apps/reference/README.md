# ala-reference

The reference app: a private modular monolith that proves Ala's public API the way a real app uses it. Today it is the walking skeleton of spec 0004, one employee module served through the native engine. Scope 039 finishes it.

## Run it

From the repository root:

```sh
bun apps/reference/main.ts
```

It prints `Listening on http://127.0.0.1:3000/`. Inside this folder, `bun run start` does the same, and `bun run dev` restarts on every change (`bun --watch`). Stop it with Ctrl+C: requests in flight finish, then it exits.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | The port, a whole number from 0 to 65535. `0` picks a free one. |
| `HOST` | `127.0.0.1` | The interface to bind. |

An invalid value prints the rule to stderr and exits with code 1.

## Routes

| Route | Body | Answers |
|---|---|---|
| `POST /employees` | `{"name":"Sam"}` | `201` with `{"id":1,"name":"Sam"}`. A blank name is `422`, a body that is not JSON is `400`. |
| `GET /employees/:id` | none | `200` with the employee, or `404`. |

Every error uses the problem shape: `{"type":"about:blank","title":...,"status":...}`, with `content-type: application/problem+json`.

## Layout

- `main.ts`: the only file with side effects (config, serve, the `Listening on` line).
- `app.ts`: `createReferenceApp()` builds the container and the app; `app` is one built at import. Importing it opens no port.
- `wiring.ts`: the container wiring (spec 0005): the store behind the `Employees` token, a transient id maker it needs, the audit log, and a scoped audit trail.
- `audit.ts`: the audit trail, a scoped value the `POST /employees` handler records into, flushed to the audit log when the request's scope is disposed.
- `config.ts`: `loadConfig`, the only place the app reads the environment.
- `modules/employee/`: the module, its routes, its service, and a temporary in memory store, which the database replaces in the employee proof.

The store and the audit log live only in memory, so a restart empties them. The audit log has no cap and grows with every `POST` until the process ends. The routes are public and the default bind is local on purpose: this app is not meant to be deployed yet.

## Testing

`bun test apps/reference` runs `app.test.ts` (the routes through `app.fetch`, plus one request through `serve`), `config.test.ts`, `main.test.ts` (the real boot command), `wiring.test.ts` (the container wiring and the dispose order), and `isolation.test.ts` (two interleaved requests that never see each other's scoped audit trail).
