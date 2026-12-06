# Verify: Configuration · spec 0006 · updated 2026-12-06
_Steps derived from spec 0006 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## Commands
- [x] `loadConfig({ schema, map, env: { PORT: "8080" } })` → a deep frozen object, `map` called once, `Bun.env` untouched → AC-1
- [x] `loadConfig` with no `env` → reads `Bun.env`; importing `ala-js/config` reads no variable → AC-1
- [x] `env: { PORT: "" }` → the schema default applies, same as an absent `PORT` → AC-2
- [x] Three bad settings → one `ConfigError` (`code: "invalid"`), message `Invalid configuration:` plus one `  NAME: text` line each, in validator order, no trailing newline, `map` not called → AC-3
- [x] A validator result with an empty `issues` array → the only line is `config: is invalid.` → AC-3
- [x] A Valibot picklist given `MODE=medium-speed` (and a value with a quote) → the line shows `[redacted]`, never the raw or JSON escaped value → AC-4
- [x] A secret that is a prefix of a longer secret → no tail of the longer one is left in the message → AC-4
- [x] `STRIPE_SIGNING` in `secrets`, plus `STRIPE_TOKEN`, `DATABASE_URL`, `DB_PASS`, `SENTRY_DSN` by pattern → `is missing.` when unset, `is invalid.` when wrong; path `["API_TOKENS", 1]` prints `API_TOKENS: is invalid.` → AC-5
- [x] `NODE_ENV=staging` with a bad `PORT` → `NODE_ENV: must be development, test, or production.` first, then the `PORT` line; unset or empty means `development`; `Production` is rejected → AC-6
- [x] A schema whose `validate` returns a promise → `code: "async_schema"`, the fixed message, empty `issues`, and no unhandled rejection later → AC-7
- [x] `secret(value)`: template string, `String`, `JSON.stringify`, `console.log`, `Bun.inspect`, `node:util` `inspect`, `structuredClone`, and an `Error` with the secret as `cause` never show the value; `reveal()` does; `secret(s) === s`; `secretList(" a , ,b")` gives two secrets → AC-8
- [x] `isKey(generateKey())` is true; 31 bytes, 33 bytes, no prefix, base64url text, and a non canonical last character are false; `isKeyList` uses the `secretList` split → AC-9
- [x] `createSigner` with a bad second previous key → `SigningError` `invalid_key` naming `previous key 2`, no part of any key in the message → AC-10
- [x] `sign` under `session` → 43 base64url characters; verifies under `session`, fails under `url`, for changed data, changed signature, and the 3 other spellings of the last character; a bad purpose throws `invalid_purpose` → AC-11
- [x] A value signed or sealed with key A → accepted by a signer with B current and A previous, rejected by a signer with only B; new output always uses the current key → AC-12
- [x] `seal(x, { expiresIn: 60 })` → opens at +59 s, `expired` at +60 s; does not open under another purpose; a `sign` output over the same payload text is `invalid` → AC-13
- [x] `for("csrf").secret()` → stable, 43 base64url characters, differs from `for("session").secret()` and from the key; `previousSecrets()` matches each previous key's derivation in order → AC-14
- [x] `verify` and `open` with `undefined`, `null`, a number, `""`, no dot, three dots, wrong length, non ASCII, and an authentic payload over broken JSON, an array, or an object without `v` → `false` or `reason: "invalid"`, never a throw → AC-15
- [x] `testKey` passes `isKey`; `testSigner({ now })` round trips and expires on the injected clock → AC-16
- [x] `bun apps/reference/main.ts` with no `APP_KEY` → serves → AC-17
- [x] `APP_KEY=base64:short-key-value PORT=abc bun apps/reference/main.ts` → exit 1, stderr names `PORT` and `APP_KEY`, shows neither value, no stack trace → AC-17
- [x] A schema or `map` that throws (for example `JSON.parse` on a bad value) → `schema_threw` or `map_threw`, the fixed message with `(SyntaxError)` style class name, no value, no `cause`, empty `issues` → AC-19
- [x] `bun run gate` and `bun run outside-view` pass; the root `ala-js` export has no `loadConfig`, `createSigner`, or `secret`; both subpaths have a README with the six package facts → AC-18

## Value sourcing
- [x] Environment record: pass `env` and confirm `Bun.env` is ignored; omit it and confirm `Bun.env` is read → AC-1
- [x] `environment`: vary `NODE_ENV` (unset, empty, each allowed value, a wrong case) and check the `map` context → AC-6
- [x] Secret names: the same issue prints validator text for `MODE` and fixed text for `MODE` listed in `secrets` → AC-5
- [x] Issue name: an issue with no path prints `config`, a path segment object uses its `key` → AC-3
- [x] Missing or invalid for a secret: unset gives `is missing.`, an empty value also gives `is missing.`, a present value gives `is invalid.` → AC-2, AC-5
- [x] Current and previous keys: `APP_KEY` and `APP_PREVIOUS_KEYS` (comma separated, newest first) reach the config as secrets in order → AC-12, AC-17
- [x] Which key an error names: break the current key, then previous key 1, then 2, and check each message → AC-10
- [x] Expiry and current time: change `now` on the signer and check `seal` and `open` follow it → AC-13
- [x] Derived keys and secrets: change only the purpose, then only the key, and check each changes the output → AC-11, AC-14
- [x] `testSigner` key: output from `testSigner()` opens on `createSigner({ key: secret(testKey) })` → AC-16
- [x] Reference app port and hostname: unset gives `127.0.0.1:3000`, `PORT=0 HOST=0.0.0.0` is read → AC-17

## Acceptance-criteria coverage
- AC-1 · Commands 1, 2 · Value sourcing 1
- AC-2 · Commands 3 · Value sourcing 5
- AC-3 · Commands 4, 5 · Value sourcing 4
- AC-4 · Commands 6, 7
- AC-5 · Commands 8 · Value sourcing 3, 5
- AC-6 · Commands 9 · Value sourcing 2
- AC-7 · Commands 10
- AC-8 · Commands 11
- AC-9 · Commands 12
- AC-10 · Commands 13 · Value sourcing 7
- AC-11 · Commands 14 · Value sourcing 9
- AC-12 · Commands 15 · Value sourcing 6
- AC-13 · Commands 16 · Value sourcing 8
- AC-14 · Commands 17 · Value sourcing 9
- AC-15 · Commands 18
- AC-16 · Commands 19 · Value sourcing 10
- AC-17 · Commands 20, 21 · Value sourcing 6, 11
- AC-18 · Commands 23
- AC-19 · Commands 22
