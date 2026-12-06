# ala-reference

The reference app: a private modular monolith that proves Ala's public API the way a real app uses it. Today it is the walking skeleton of spec 0004, one employee module served through the native engine. Scope 039 finishes it.

## Run it

From the repository root:

```sh
bun apps/reference/main.ts
```

It prints `Listening on http://127.0.0.1:3000/`. Inside this folder, `bun run start` does the same, and `bun run dev` restarts on every change (`bun --watch`). Stop it with Ctrl+C: requests in flight finish, the store, the audit log, and the logger close in that order, then it exits. A shutdown that takes longer than 10 seconds exits with code 1 and logs the step still running.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | The port, a whole number from 0 to 65535. `0` picks a free one. |
| `HOST` | `127.0.0.1` | The interface to bind. |
| `NODE_ENV` | `development` | `development`, `test`, or `production`. |
| `APP_KEY` | none | The application key (`base64:` plus 32 random bytes). Optional until a module signs something. |
| `APP_PREVIOUS_KEYS` | none | Earlier keys, comma separated, newest first, for rotation. |
| `LOG_LEVEL` | `info` | `trace`, `debug`, `info`, `warn`, `error`, `fatal`, or `silent` (case sensitive). |
| `LOG_FORMAT` | depends | `json` or `pretty`. Unset, it is `pretty` on a terminal and `json` otherwise. |

An invalid value stops startup with exit code 1 and one message on stderr that lists every bad setting, one per line (`  PORT: must be a whole number from 0 to 65535.`). No value is ever printed, and a key only ever shows `is invalid.`.

## Routes

| Route | Body | Answers |
|---|---|---|
| `POST /employees` | `{"name":"Sam"}` | `201` with `{"id":1,"name":"Sam"}`. A blank name is `422`, a body that is not JSON is `400`. |
| `GET /employees/:id` | none | `200` with the employee, or `404`. |

`POST /employees` writes one log record, `Employee created.`, with `employeeId`, `module: "employee"`, and the request's `requestId`. Piped or redirected, stdout gets it as one JSON line:

```json
{"time":"2026-12-06T06:40:23.231Z","level":"info","message":"Employee created.","requestId":"2fb2fbba-…","module":"employee","employeeId":1}
```

An unexpected error in a request is logged the same way as `Request failed.`, and its `500` body stays bare.

Every error uses the problem shape: `{"type":"about:blank","title":...,"status":...}`, with `content-type: application/problem+json`.

## Layout

- `main.ts`: the only file with side effects (config, the logger, booting and serving the app, the `Listening on` line). It hands the logger over once. A boot or serve failure after the logger exists is logged as `Startup failed.` at `fatal`; when `serve` fails (for example a taken port), it first awaits `app.stop()` so every provider hook runs.
- `app.ts`: `createReferenceApp({ logger?, auditLog?, configure?, scopeMetadata? })` boots the app through `bootApp` (spec 0008) with two providers, in order: `auditLog`, then `wiring` (the container, which needs the audit log). Without a logger it uses one with no sinks, so tests stay silent. A test passes its own `auditLog` provider to swap in a fake. Importing the file builds nothing and opens no port.
- `wiring.ts`: `wiring(auditLog)`, the container wiring (spec 0005): the store behind the `Employees` token, a transient id maker it needs, and a scoped audit trail that writes to the audit log it receives as a plain argument. The logger and the audit log are not container bindings since spec 0008.
- `audit.ts`: `auditLogProvider`, the provider that adds the audit log and closes it at shutdown, and the audit trail, a scoped value the `POST /employees` handler records into, flushed to the audit log when the request's scope is disposed.
- `config.ts`: `loadReferenceConfig`, built on `loadConfig` from `ala-js/config`, the only place the app reads the environment.
- `modules/employee/`: the module, its routes, its service, and a temporary in memory store, which the database replaces in the employee proof.

The store and the audit log live only in memory, so a restart empties them. The audit log has no cap and grows with every `POST` until the process ends. The routes are public and the default bind is local on purpose: this app is not meant to be deployed yet.

## Testing

`bun test apps/reference` runs `app.test.ts` (the routes through `app.fetch`, plus one request through `serve`), `config.test.ts`, `main.test.ts` (the real boot command), `boot.test.ts` (a clean boot), `wiring.test.ts` (the container wiring, a replaced audit log provider, and the stop order), and `isolation.test.ts` (two interleaved requests that never see each other's scoped audit trail, and each log their own `requestId`).
