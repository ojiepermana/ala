# Verify: Walking Skeleton · spec 0004 · updated 2026-12-06
_Steps derived from spec 0004 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

None. The skeleton has no UI.

## Commands

Run from the repository root. `$URL` is the address the `Listening on` line prints.

- [x] `env -u PORT -u HOST bun apps/reference/main.ts` → prints exactly `Listening on http://127.0.0.1:3000/` → AC-1
- [x] `PORT=0 bun apps/reference/main.ts` → the line carries a real port, not `:0` → AC-1
- [x] `cd apps/reference && bun run start` and `bun run dev` → both boot (`dev` restarts on a change) → AC-1
- [x] `curl -i -X POST $URL/employees -d '{"name":"  Sam  "}'` (no content type) on a fresh app → `201`, `content-type` starts with `application/json`, body `{"id":1,"name":"Sam"}`; the next valid POST gets `id` 2 → AC-2
- [x] `curl -i $URL/employees/1` → `200 {"id":1,"name":"Sam"}` → AC-3
- [x] `curl -i $URL/employees/<id>` for `2` (unknown), `abc`, `0`, `1.5`, `01`, `1e0`, `0x1` → each `404` in the problem shape, title `Not Found` → AC-3
- [x] POST `{"name":""}` and `{"name":"   "}` → `422`, `content-type: application/problem+json`, exactly `{"type":"about:blank","title":"Validation failed","status":422,"errors":{"name":["Name must not be blank"]}}` → AC-4
- [x] POST `{}` → `422`, `errors.name` is a nonempty list of strings; then a valid POST still gets the next unused `id` → AC-4
- [x] POST an empty body, and POST `nope` → `400`, title `Bad Request`, detail `The request body is not valid JSON.` → AC-5
- [x] `curl -i $URL/nope` → `404`; `curl -i -X PUT $URL/employees` → `405` with `Allow: POST`; every error has `content-type: application/problem+json` exactly (no charset) → AC-6
- [x] `curl -i $URL/employees/%E0` → `400`, title `Bad Request`, no `detail` (an undecodable parameter) → AC-6
- [x] A handler that throws `new HttpError(409, "Already exists.")` → `409`, title `Conflict`, that detail. A handler that throws `new Error("secret")` → bare `500`, title `Internal Server Error`, body does not contain `secret`, error on stderr, next request served (`bun test packages/ala-js/src/http/kernel.test.ts`) → AC-7
- [x] A handler returning plain data → JSON with the route's `status` (or `200`); `undefined` → `204` with no body; a `Response` → sent unchanged (kernel tests) → AC-8
- [x] Two apps from the same modules: create in one, `GET /employees/1` in the other → `404`. `createApp` throws on a repeated module name, a duplicate method and path, a bad pattern, a status of `204`, and an async `setup`. `bun -e 'await import("./apps/reference/app.ts")'` exits with no port opened → AC-9
- [x] Remove the `@ts-expect-error` above a missing `provide` key in `packages/ala-js/src/core/app.types.test.ts` → `bun check` fails; restored, `bun check` and `bun test` both pass, and the bypassed call throws `Module "employee" needs "employees", but createApp was given no such key in provide.` → AC-10
- [x] `PORT=abc bun apps/reference/main.ts` → stderr is exactly `Invalid configuration: PORT must be a whole number from 0 to 65535.`, no stack trace, no `abc`, exit code 1. `HOST="   "` → `Invalid configuration: HOST must not be blank.` `PORT=""` → defaults to 3000 → AC-11
- [x] Start the app, hold a slow request, send `SIGTERM` → the request finishes in full, stop hooks run in reverse module order, exit code 0. Same with `SIGINT`. A failing stop hook → logged, the rest still run, exit code 1. A second signal while stopping → exit code 1 at once (`bun test packages/ala-js/tests/shutdown.test.ts`) → AC-12
- [x] `bun test apps/reference/app.test.ts` → the portless `app.fetch` tests and the served POST through `serve` on port 0 agree on status and body → AC-13
- [x] `bun run gate` → passes; `bun run outside-view` → prints `1.4.5`, `200`, `201` and passes `bun check` with the `@ts-expect-error` case → AC-14
- [x] `grep -rn '\bServer\b' packages/ala-js/src/http/*.ts` → only string literals, no doc comment or exported name; `packages/ala-js/package.json` has no `dependencies` → AC-14

## Value sourcing

- [x] Port and hostname come from `loadConfig`: `PORT=4123 HOST=0.0.0.0` → the `Listening on` line shows `0.0.0.0:4123` → Boot
- [x] The store comes from `provide.employees`: two app instances each start at `id` 1 → Boot, POST `id`
- [x] `body.name` is the schema's trimmed output: `"  Ann "` is stored as `"Ann"` → POST
- [x] Status `201` comes from the route's `status` option: change it to `202` in a local edit → the response follows → POST
- [x] The GET `id` is used only when the parameter matches `/^[1-9][0-9]*$/`: `01` and `1e0` → `404` even when employee 1 exists → GET
- [ ] `errors` keys are issue paths joined with `.`, or `body` with no path: POST `[]` → key `body` → 422
- [x] `Allow` lists the declared methods for the path, in order, with no repeats (kernel test with `POST`, `PUT`, `POST`) → 405
- [x] The config error message is fixed text, never the value: `PORT=99999` → message has no `99999` → Config error
- [x] Exit codes: `0` after a clean stop, `1` after a failed step or a second signal → Shutdown

## Acceptance-criteria coverage

- AC-1: boot commands, `main.test.ts`
- AC-2, AC-3, AC-4, AC-5: curl steps, `apps/reference/app.test.ts`
- AC-6, AC-7, AC-8: curl steps, `packages/ala-js/src/http/kernel.test.ts`
- AC-9: `packages/ala-js/src/core/app.test.ts`, the import check
- AC-10: `packages/ala-js/src/core/app.types.test.ts`, outside view
- AC-11: `apps/reference/config.test.ts`, `main.test.ts`
- AC-12: `packages/ala-js/tests/shutdown.test.ts`, `packages/ala-js/src/core/serve.test.ts`
- AC-13: the served path test in `apps/reference/app.test.ts`
- AC-14: gate, outside view, grep, manifest check
