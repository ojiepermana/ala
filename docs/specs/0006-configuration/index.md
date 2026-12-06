# 0006. Configuration: one validated load, secret values, and the shared signer

**Date**: 2026-12-06
**Status**: Accepted

## Summary

An app describes its settings once, with any Standard Schema validator (the shared interface that Valibot, Zod, and ArkType implement), and `loadConfig` checks the environment against it a single time at startup. Every problem is reported in one message that names the setting and the rule. The value of a secret setting can never appear in it, and other values are scrubbed on a best effort basis. A secret is wrapped so that printing or logging it gives `[redacted]`. One application key, with a list of earlier keys for rotation, feeds one signer built on Web Crypto, and each use (sessions, tokens, temporary URLs, CSRF) gets its own derived key so a signature made for one use never passes for another.

## Requirements

**User stories**:

- As an app author, I want to declare my settings in one `config.ts` and get a typed, frozen object back, so that the rest of my code never reads the environment.
- As an operator, I want a failed start to list every missing or wrong setting at once, without printing any secret, so that I can fix a deploy in one pass and paste the error into a ticket safely.
- As an app author, I want a secret to stay hidden when it is logged or serialized by accident, so that a careless `console.log(config)` is not an incident.
- As the author of a later scope (021, 022, 029, 030, 043), I want one signer and one key rotation rule, so that I do not invent my own.

**Acceptance criteria**:

- **AC-1 (load)**: `loadConfig({ schema, map })` validates the environment record with `schema`, calls `map(values, { environment })` exactly once, and returns the result deep frozen (plain objects and arrays, recursively). With no `env` option it reads `Bun.env`. With an `env` option it reads only that record. Importing `ala-js/config` reads no environment variable.
- **AC-2 (empty is unset)**: a variable whose value is the empty string is removed from the record before validation, so a schema default applies to `PORT=` exactly as it does when `PORT` is absent.
- **AC-3 (all problems at once)**: when validation fails, `loadConfig` throws one `ConfigError` with `code: "invalid"`. The setting name of an issue is the first segment of its path. `issues` holds one entry per setting name, in the order the validator first reported each name, and `message` is `Invalid configuration:` followed by one line per issue in the form two spaces, name, colon, space, text. Lines are joined with `\n` and there is no trailing newline. `map` is not called. A validator result with an `issues` array counts as a failure even when the array is empty, and then the only line is `config: is invalid.`.
- **AC-4 (scrubbed messages, best effort)**: for a setting that is not secret, the text of an issue is the validator's message, with every exact copy of a received value replaced by `[redacted]`. This covers the value of the setting the issue is about and the value of every secret setting, in both raw form and JSON escaped form, when the value is 4 characters or longer. Longer values are replaced first. This is best effort: a validator that prints a transformed value (trimmed, parsed, or one element of a split list) is not caught. The strict guarantee is AC-5.
- **AC-5 (secret settings, strict)**: a setting is secret when its name equals an entry of the `secrets` option exactly, or matches `/KEY|SECRET|TOKEN|PASS|CREDENTIAL|AUTH|PRIVATE|DSN|URL$/i` (so `DATABASE_URL`, `DB_PASSWORD`, and `SENTRY_DSN` are secret without being listed). An issue for a secret setting never uses the validator's message. Its text is `is missing.` when the variable is unset and `is invalid.` otherwise.
- **AC-6 (environment)**: the environment name comes from `NODE_ENV`. Unset or empty means `development`. The allowed values are exactly `development`, `test`, and `production`, compared case sensitively. Any other value adds the issue `NODE_ENV: must be development, test, or production.` as the first line of the same `ConfigError`, together with the schema issues.
- **AC-7 (synchronous)**: `loadConfig` is synchronous. A schema whose `validate` returns a thenable (an object with a `then` function) makes it throw a `ConfigError` with `code: "async_schema"`, the message `Invalid configuration: the schema must validate synchronously.`, and empty `issues`. Before throwing, `loadConfig` attaches an empty rejection handler to the thenable, so a later rejection cannot crash the process. A `map` that returns a thenable is handled the same way, with `code: "async_map"` and the message `Invalid configuration: the map function must return synchronously.` (added after the review of 2026-12-06).
- **AC-8 (secret values)**: `secret(value)` returns a frozen `Secret`. Template strings and `String()` give `[redacted]`. `JSON.stringify` gives `"[redacted]"`. `console.log`, `Bun.inspect`, and `node:util` `inspect` give `Secret([redacted])`. `structuredClone` does not carry the value. Only `reveal()` returns it. `secret()` of a `Secret` returns the same object, and `isSecret` tells a `Secret` from anything else. `secretList` splits on commas, trims each part, drops empty parts, and wraps the rest.
- **AC-9 (key format)**: an application key is the text `base64:` followed by the standard base64 form (with padding) of exactly 32 bytes. `generateKey()` returns a fresh one from `crypto.getRandomValues`. `isKey(value)` is true only for that exact shape in its canonical spelling (decoding the base64 text and encoding it again gives the same text). `isKeyList(value)` is true when every part of a comma separated string passes `isKey`, using the same split, trim, and drop empty rule as `secretList`.
- **AC-10 (signer creation)**: `createSigner({ key, previousKeys })` takes `Secret<string>` values and resolves to a signer. A key that is not a `Secret`, or whose revealed value fails `isKey`, rejects with a `SigningError` whose `code` is `invalid_key` and whose message says which key is wrong (`the current key` or `previous key 2`, counted from 1) and never contains any part of a key.
- **AC-11 (sign and verify by purpose)**: `signer.for(purpose).sign(data)` resolves to a 43 character base64url string (HMAC with SHA-256). `verify(data, signature)` resolves to `true` for the same purpose and data, and `false` for changed data, a changed signature, or another purpose. Exactly one spelling of a signature verifies: a string that decodes to the right bytes but is not the canonical base64url text gives `false`. `for` with a purpose that does not match `/^[a-z][a-z0-9._:-]{0,63}$/` throws a `SigningError` with code `invalid_purpose`.
- **AC-12 (rotation)**: new signatures and sealed values always use the current key. `verify` and `open` accept output made with the current key or any previous key, trying the current one first. Output made with a key that is in neither place is rejected.
- **AC-13 (seal and open)**: `seal(value, { expiresIn })` packs a JSON value and an optional expiry (whole seconds from now) into one URL safe string. `open(sealed)` resolves to `{ ok: true, value }`, or `{ ok: false, reason: "expired" }` when the signature is good and the expiry has passed, or `{ ok: false, reason: "invalid" }` for everything else. A sealed value does not open under another purpose, and a raw `sign` output can never be used to forge a sealed value.
- **AC-14 (derived secret)**: `signer.for(purpose).secret()` resolves to a `Secret<string>` (43 character base64url) derived from the current key and the purpose. It is stable for the same key and purpose, differs across purposes, and differs from the application key. `previousSecrets()` resolves to the same derivation for each previous key, in order.
- **AC-15 (hostile input)**: `verify` and `open` never throw or reject for any input, including a value that is not a string (a missing cookie arrives as `undefined`). Wrong type, wrong length, wrong alphabet, missing parts, and broken JSON all give `false` or `reason: "invalid"`.
- **AC-16 (tests)**: `ala-js/testing` exports `testKey` (a constant, valid, clearly fake key) and `testSigner({ now })`, a real signer on that key. `createSigner` and `testSigner` accept `now` (a function that returns milliseconds), so an expiry test needs no waiting.
- **AC-17 (reference app)**: the reference app's `config.ts` uses `loadConfig`. It boots with no `APP_KEY`. A malformed `APP_KEY` together with a bad `PORT` stops startup with exit code 1 and one stderr message that names both and shows neither value, with no stack trace. `PORT` and `HOST` keep their defaults and rules from spec 0004.
- **AC-19 (thrown errors)**: when the schema's `validate` throws, `loadConfig` throws a `ConfigError` with `code: "schema_threw"` and the message `Invalid configuration: the schema threw while validating.`. When `map` throws, it throws a `ConfigError` with `code: "map_threw"` and the message `Invalid configuration: the map function threw.`. When the thrown value is an `Error`, its class name is added before the full stop in parentheses, for example `(TypeError)`. Neither error carries the thrown value's message or a `cause`, and both have empty `issues`.
- **AC-18 (package facts)**: `ala-js/config` and `ala-js/signing` are subpath exports with a `README.md` each that carries the six package facts. Neither is exported again from the root `ala-js`. `bun run gate` and `bun run outside-view` pass.

## Decision

**Chosen option**: Option 1: a Standard Schema loader, a `Secret` wrapper, and a separate signing folder with keys derived per purpose.

Ala ships `loadConfig`, `secret`, and `ConfigError` in `ala-js/config`, and `createSigner`, `generateKey`, and `isKey` in a new `ala-js/signing`. Both are zero dependency and build only on `Bun.env` and Web Crypto.

## Rationale

Reasoning and options: see [rationale.md](./rationale.md).

## Feature design

### Where the code lands

| Folder | Subpath | Tier | Imports | Holds |
|---|---|---|---|---|
| `src/support/` (new) | none | 0 | nothing | `standard-schema.ts`, moved from `src/http/` because a second folder now needs it (spec 0001 said `support` appears at that moment) |
| `src/config/` (new) | `ala-js/config` | 1 | `support` | `load.ts`, `errors.ts`, `secret.ts`, `environment.ts`, `index.ts` |
| `src/signing/` (new) | `ala-js/signing` | 1 | `config` (for `Secret`) | `keys.ts`, `signer.ts`, `errors.ts`, `index.ts` |
| `src/testing/` | `ala-js/testing` | 3 | `signing`, `config` | `test-signer.ts` |
| `src/http/` | `ala-js/http` | 1 | `support` | keeps exporting the `StandardSchemaV1` type from its `index.ts`, so no public name moves |

`ala-js/config` also exports the `StandardSchemaV1` type, so every type in its public signatures is reachable from its own subpath (spec 0001 rule 10). The signer is not an adapter behind a contract (nothing outside the process is involved), so it gets no fake and no conformance suite. Tests use the real signer through `testSigner`.

### Data model

Nothing is stored. The values that exist only in memory:

| Value | Shape | Notes |
|---|---|---|
| Environment record | `Record<string, string \| undefined>` | `Bun.env` or the `env` option. Never changed by Ala. |
| `Environment` | `"development" \| "test" \| "production"` | From `NODE_ENV`. |
| `Secret<T>` | class with one private field | Frozen. Only `reveal()` reads the field. |
| Application key | 32 random bytes, written `base64:<44 characters>` | Held as `Secret<string>` until `createSigner` imports it. |
| Derived keys | `CryptoKey`, not extractable | One per key and purpose and use, cached inside the signer. |
| Sealed value | `<payload>.<signature>` | Both parts base64url without padding. Signed, not encrypted. |

### Public surface: `ala-js/config`

```ts
export type Environment = "development" | "test" | "production";

export interface LoadConfigOptions<S extends StandardSchemaV1, T> {
  readonly schema: S;
  readonly map: (
    values: StandardSchemaV1.InferOutput<S>,
    context: { readonly environment: Environment },
  ) => T;
  /** Defaults to `Bun.env`. Tests pass a plain record. */
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  /** Names whose startup errors use fixed text. Added to the name pattern. */
  readonly secrets?: readonly string[] | undefined;
}

export function loadConfig<S extends StandardSchemaV1, T>(
  options: LoadConfigOptions<S, T>,
): DeepReadonly<T>;

export function readEnvironment(env?: Readonly<Record<string, string | undefined>>): Environment;

export interface Secret<T> {
  reveal(): T;
}
export function secret<T>(value: T | Secret<T>): Secret<T>;
export function isSecret(value: unknown): value is Secret<unknown>;
/** Splits a comma separated value, trims each part, drops empty parts, wraps each. */
export function secretList(value: string | undefined): readonly Secret<string>[];

export interface ConfigIssue {
  readonly name: string;
  readonly message: string;
}
export class ConfigError extends Error {
  /** `name` is "ConfigError". */
  readonly code: "invalid" | "async_schema" | "schema_threw" | "map_threw" | "async_map";
  readonly issues: readonly ConfigIssue[];
}
export type DeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends Secret<unknown>
    ? T
    : T extends readonly (infer U)[]
      ? readonly DeepReadonly<U>[]
      : T extends object
        ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
        : T;
```

How `loadConfig` works, in order:

1. Copy the record and drop every key whose value is `""` or `undefined`.
2. Read `NODE_ENV` from the copy. An unknown value becomes the first issue and the environment falls back to `development` for the rest of the pass.
3. Call `schema["~standard"].validate(copy)` inside a `try`. The whole record is passed, so the schema should be a plain object schema that ignores unknown keys, not a strict one. A throw becomes `schema_threw` and a returned thenable becomes `async_schema` (AC-19, AC-7). A result that is not an object breaks the Standard Schema contract and counts as a failure with an empty `issues` array, so it prints `config: is invalid.`.
4. Turn each validator issue into a `ConfigIssue` (rules below). If the result has an `issues` array or step 2 added an issue, throw `ConfigError`.
5. Call `map` inside a `try`, deep freeze the result, and return it. A throw becomes `map_threw` (AC-19), and a returned thenable becomes `async_map` (AC-7). The original error is dropped on purpose, because its message may repeat a value. To debug a failing `map`, call it from a test.

The deep freeze walks plain objects (prototype `Object.prototype` or `null`) and arrays, keeps a set of visited objects so a cycle cannot loop, and leaves everything else (a `Secret`, a `Date`, a `URL`, a function) as it is. The `DeepReadonly` type cannot see that difference, so it also marks the fields of a class instance as read only, which is harmless.

How an issue is formatted:

- **Name**: `String()` of the first path segment (a segment that is an object contributes its `key`). Deeper segments are ignored, so `["LIST", 1]` is `LIST`. An issue with no path, or an empty path, gets the name `config`. This one name drives everything below.
- **Secret setting** (AC-5): `is missing.` when the name is absent from the copy made in step 1, else `is invalid.`.
- **Other setting**: the validator's message after scrubbing (AC-4), with a full stop added when it does not end in `.`, `!`, or `?`.
- **Scrubbing**: collect the value of the issue's own setting and the value of every secret setting present in the copy, keep those of 4 characters or more, add the JSON escaped form of each (`JSON.stringify(value).slice(1, -1)`), sort by length, longest first, and replace every occurrence of each with `[redacted]`.
- **Several issues for one name**: keep the first.
- **Malformed issues**: an issue that is not an object gets the name `config`. A message that is not a non empty string, or any getter on the issue that throws, gives the fixed text `is invalid.`. The thrown value is dropped, so a malformed issue can never print a value, and `loadConfig` still throws only `ConfigError`.

`readEnvironment` applies only the `NODE_ENV` rule and throws the same `ConfigError` for an unknown value. It exists for code that needs the name before config is loaded, such as the CLI in scope 014.

`Secret` is a class with a `#value` private field and three methods that all hide it: `toString`, `toJSON`, and `[Symbol.for("nodejs.util.inspect.custom")]`. The instance is frozen and the class is not exported, only the interface and the two functions.

### Public surface: `ala-js/signing`

```ts
export function generateKey(): string;
export function isKey(value: unknown): value is string;
export function isKeyList(value: unknown): value is string;

export interface CreateSignerOptions {
  readonly key: Secret<string>;
  /** Newest first. Used only to verify. */
  readonly previousKeys?: readonly Secret<string>[] | undefined;
  /** Milliseconds since the epoch. Defaults to `Date.now`. */
  readonly now?: (() => number) | undefined;
}
export function createSigner(options: CreateSignerOptions): Promise<Signer>;

export interface Signer {
  for(purpose: string): PurposeSigner;
}

export type JsonValue =
  | string | number | boolean | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export type OpenResult =
  | { readonly ok: true; readonly value: JsonValue }
  | { readonly ok: false; readonly reason: "invalid" | "expired" };

export interface PurposeSigner {
  sign(data: string | Uint8Array): Promise<string>;
  verify(data: string | Uint8Array, signature: unknown): Promise<boolean>;
  seal(value: JsonValue, options?: { readonly expiresIn?: number | undefined }): Promise<string>;
  open(sealed: unknown): Promise<OpenResult>;
  secret(): Promise<Secret<string>>;
  previousSecrets(): Promise<readonly Secret<string>[]>;
}

export class SigningError extends Error {
  /** `name` is "SigningError". */
  readonly code: "invalid_key" | "invalid_purpose" | "invalid_expiry" | "invalid_value";
}
```

The exact algorithms, so the build invents none:

- **Key check**: `isKey` is `typeof value === "string"`, a match of `/^base64:[A-Za-z0-9+/]{43}=$/`, and the canonical check: decoding the 44 characters and encoding the bytes again gives the same 44 characters. `generateKey` is `"base64:" +` the standard base64 of 32 bytes from `crypto.getRandomValues`.
- **Import**: each key's 32 bytes are imported once in `createSigner` as an HKDF key (HKDF is a standard step that turns one key into many independent ones), not extractable.
- **Derivation**: HKDF with SHA-256, a salt of 32 zero bytes, and `info` set to the UTF-8 bytes of `ala:v1:<use>:<purpose>`. `<use>` is `sign` for `sign` and `verify`, `seal` for `seal` and `open`, and `secret` for `secret` and `previousSecrets`. The `sign` and `seal` uses derive an HMAC SHA-256 key of 256 bits. The `secret` use derives 256 bits and encodes them as base64url without padding.
- **Caching**: `for(purpose)` is synchronous. It validates the purpose, then returns one cached object per purpose. Each derived key is created on first use and its promise is cached.
- **`sign`**: a string is encoded as UTF-8. The output is the base64url form, without padding, of the 32 byte HMAC.
- **`verify`**: a signature that is not a string of exactly 43 base64url characters gives `false`. So does one that is not canonical (decode it, encode the 32 bytes again, and compare with the input). Otherwise `crypto.subtle.verify` runs against the current derived key, then each previous one, and the first match gives `true`. `crypto.subtle.verify` compares in constant time, so no comparison is written by hand.
- **`seal`**: the payload is `JSON.stringify({ v: value })` or `JSON.stringify({ v: value, e: expiry })`, where `expiry` is `Math.floor(now() / 1000) + expiresIn`. The payload text is encoded as base64url without padding, that text is signed with the `seal` key, and the result is `<payload>.<signature>`. An `expiresIn` that is present and not `undefined` must pass `Number.isSafeInteger(x) && x > 0`, or `seal` rejects with `invalid_expiry`. The computed `expiry` must also be a safe integer (a sum past 2^53, or a `now()` that is not a number, would make a value `open` always rejects), or `seal` rejects with `invalid_expiry`. A top level value of `undefined`, a function, or a symbol is checked first and rejects with `invalid_value`, and so does any throw from `JSON.stringify` (a cycle or a `BigInt`). Anything else follows `JSON.stringify`, so the round trip can lose information: a nested `undefined` is dropped, `NaN` becomes `null`, and a `Date` becomes a string. The README says so.
- **`open`**: an input that is not a string is `invalid`. Split at the last `.`. Verify the signature over the payload text first, with the same rules as `verify`. Only then decode and parse. The parsed value must be an object that is not `null` and not an array, with `Object.hasOwn(parsed, "v")` true and, when `e` is present, `Number.isSafeInteger(e)` true. If `e` is present and `Math.floor(now() / 1000) >= e`, the result is `expired`. Any other failure is `invalid`.
- **`createSigner` errors**: keys are checked current first, then previous in order, and the first bad one rejects. A key is bad when `isSecret(key)` is false or `isKey(key.reveal())` is false.
- **Failed derivation**: a derived key promise is cached only once it has resolved, so one failure is not remembered.

The exact error messages:

| Code | Message |
|---|---|
| `invalid_key` | `Invalid signing key: the current key must be base64: followed by 32 bytes.` or `Invalid signing key: previous key N must be base64: followed by 32 bytes.` |
| `invalid_purpose` | `Invalid signing purpose: use lowercase letters, digits, and . _ : - with a letter first, at most 64 characters.` |
| `invalid_expiry` | `Invalid expiry: expiresIn must be a positive whole number of seconds.` |
| `invalid_value` | `Invalid value: only JSON values can be sealed.` |

A new format later means a new `v2` in `info`, which gives new derived keys, so old and new output can never be confused.

### Public surface: `ala-js/testing`

```ts
/** "base64:" plus the base64 of the 32 ASCII bytes "ala-test-key-not-for-production!". */
export const testKey: string;
export function testSigner(options?: { readonly now?: () => number }): Promise<Signer>;
```

### The reference app

`apps/reference/config.ts` becomes:

```ts
import { loadConfig, secret, secretList, type Secret } from "ala-js/config";
import { isKey, isKeyList } from "ala-js/signing";
import * as v from "valibot";

const KEY_RULE = "must be base64: followed by 32 random bytes.";
const PORT_RULE = "must be a whole number from 0 to 65535.";
const HOST_RULE = "must not be blank.";

const schema = v.object({
  PORT: /* the spec 0004 pipe, with PORT_RULE as every message */,
  HOST: /* the spec 0004 pipe, with HOST_RULE as every message */,
  APP_KEY: v.optional(v.pipe(v.string(KEY_RULE), v.check(isKey, KEY_RULE))),
  APP_PREVIOUS_KEYS: v.optional(v.pipe(v.string(KEY_RULE), v.check(isKeyList, KEY_RULE))),
});

export const loadReferenceConfig = (env?: Record<string, string | undefined>) =>
  loadConfig({
    schema,
    ...(env === undefined ? {} : { env }),
    map: (values, { environment }) => ({
      environment,
      http: { port: values.PORT, hostname: values.HOST },
      key: values.APP_KEY === undefined ? undefined : secret(values.APP_KEY),
      previousKeys: secretList(values.APP_PREVIOUS_KEYS),
    }),
  });
```

- `main.ts` calls `loadReferenceConfig()` and `serve(app, config.http)`. Its `fail` helper is unchanged: it prints `error.message` and exits with code 1.
- The two rule texts lose the leading name they had in spec 0004, because `loadConfig` now prints the name itself. The output lines are `  PORT: must be a whole number from 0 to 65535.` and `  HOST: must not be blank.`.
- `main.ts` does not create a signer yet, because no module signs anything. The first scope that needs one (021 or 022) adds `createSigner({ key: config.key, previousKeys: config.previousKeys })` to the wiring, after it has made `APP_KEY` required in the schema or narrowed `config.key` away from `undefined`. `APP_KEY` stays optional until then, which is how the starter boots without a key.
- The key messages above are never printed, because both names match the secret pattern. They exist so the schema reads clearly.
- The old first line format `Invalid configuration: PORT must be ...` from spec 0004 AC-11 is replaced by the list format of AC-3. Update `config.test.ts` (its exact strings and its table of bad values), `main.test.ts`, and `boot.test.ts` to match.

### Value sourcing

| Action | Value | Source |
|---|---|---|
| `loadConfig` | The environment record | The `env` option, else `Bun.env`. Bun fills it from the process environment and its `.env` files before any code runs. |
| `loadConfig` | `environment` | `NODE_ENV` in that record. Default `development`. |
| `loadConfig` | Which names are secret | The `secrets` option (exact match) plus the fixed pattern in AC-5, both tested against the first path segment. |
| `loadConfig` | Text for a thrown schema or `map` | Fixed in AC-19, plus the thrown error's class name. |
| `loadConfig` | Issue name | The first segment of the validator issue's `path`, else `config`. |
| `loadConfig` | Issue text | The validator issue's `message`, scrubbed with values read from the record. Fixed text for a secret setting. |
| `loadConfig` | "missing" or "invalid" for a secret | Whether the name is present in the record after step 1. |
| `createSigner` | Current key | `APP_KEY`, read by the app's schema and wrapped by its `map`. |
| `createSigner` | Previous keys | `APP_PREVIOUS_KEYS`, comma separated, newest first, through `secretList`. |
| `createSigner` | Which key the error names | Position in the options: `the current key`, or `previous key N` counted from 1. |
| `sign`, `seal` | Signing key | HKDF from the current key with `info` as fixed above. |
| `seal` | Expiry | `now()` from the signer options (default `Date.now`) plus the `expiresIn` argument. |
| `open` | Current time | The same `now()`. |
| `secret` | Derived secret | HKDF from the current key with the `secret` use. |
| `generateKey` | Random bytes | `crypto.getRandomValues`. |
| `testSigner` | Key | The `testKey` constant fixed above. |
| Reference app | Port and hostname | `PORT` and `HOST`, defaults `3000` and `127.0.0.1` (spec 0004). |

### Key invariants

- The environment is read in one place per app: its `config.ts`. No folder in `ala-js` reads `Bun.env` or `process.env` outside `loadConfig` and `readEnvironment`, and neither runs at import time.
- No error or log line written by `ala-js/config` or `ala-js/signing` contains the value of a secret setting or any part of a key. For other settings the scrub is best effort (AC-4).
- The raw application key is never used to sign, and is never handed to another API. Only derived keys and derived secrets leave the signer.
- A signature or sealed value is valid for exactly one purpose and one use.
- `open` checks the signature before it parses anything, and reports `expired` only for an authentic value.
- The returned config is frozen. Nothing in the app can change a setting after startup.
- Config reaches services as plain arguments (spec 0003, W1 to W7). There is no global config object and no lookup by string.

### Security model

- There are no users or roles here. The trust line is between the process and everything that can read its output: logs, error pages, tickets, and crash reports.
- A sealed value is signed, not encrypted. Anyone who holds it can read the payload, so never seal a secret. The README says this in its first paragraph.
- A `Secret` protects against accidents, not against code that calls `reveal()`. Code review should treat each `reveal()` call as the place to look.
- `testKey` is public. Nothing stops an app from using it in production, so the README warns against it and scope 037 gets a follow up to refuse it there.
- The purpose is a fixed string in code, never user input.
- Use one application key per environment. A key shared by staging and production makes a token from one valid in the other. The README says so.
- `toEqual` and `Bun.deepEquals` treat any two `Secret` objects as equal, so a test must compare `reveal()` results. The README says so.
- Rotation: put the old `APP_KEY` at the front of `APP_PREVIOUS_KEYS`, set a new `APP_KEY`, and remove an old key once everything signed with it has expired. Removing a key from both places rejects its output at once, which is the response to a leaked key.
- `.env` files hold secrets and must not be committed. The scaffold in scope 015 writes the `.gitignore` entry and a `.env.example`.

### Configuration required

Ala itself requires none of these. An app's schema decides which are required.

- `NODE_ENV`: `development`, `test`, or `production`. Bun also uses it to pick `.env.development`, `.env.test`, or `.env.production`, and `bun test` sets it to `test`.
- `APP_KEY`: the application key. Needed only by an app that creates a signer.
- `APP_PREVIOUS_KEYS`: earlier keys, comma separated, newest first. Optional.
- `PORT`, `HOST`: unchanged from spec 0004 (reference app).

Bun behaviors this design leans on, probed on 1.4.5 on 2026-12-06: `Bun.env` is the same object as `process.env`. A real environment variable wins over a `.env` file. `.env.production` overrides `.env` when `NODE_ENV=production`. `bun test` sets `NODE_ENV=test` and skips `.env.local`. A binary made with `bun build --compile` still reads `.env` files from the working directory at run time. An entry such as `NAME=` gives the empty string, not `undefined`. Not probed: whether `.env.development` loads when `NODE_ENV` is unset.

### Critical test scenarios

- Happy path: a record with valid values gives a frozen, typed object, `map` runs once, and `Bun.env` is untouched when `env` is passed, verifies **AC-1**.
- Empty value: `PORT=""` takes the schema default, verifies **AC-2**.
- Three bad settings give one error with three lines in validator order, and `map` is not called, verifies **AC-3**.
- A Valibot default message that repeats a 12 character received value prints with `[redacted]` in its place, also when the value contains a quote, and a secret that is a prefix of a longer secret leaves no tail behind, verifies **AC-4**.
- A schema whose transform throws an error that carries the value, and a `map` that calls `JSON.parse` on a bad value, each give the fixed AC-19 text with the class name and no value, verifies **AC-19**.
- `STRIPE_SIGNING` listed in `secrets`, and `STRIPE_TOKEN`, `DATABASE_URL`, and `DB_PASS` matched by pattern, all print fixed text for the unset and the wrong case, and an issue at path `["API_TOKENS", 1]` prints as `API_TOKENS: is invalid.`, verifies **AC-5**.
- `NODE_ENV=staging` plus one schema issue gives both lines, `NODE_ENV` first, verifies **AC-6**.
- An async schema throws `async_schema`, verifies **AC-7**.
- Every printing path of a `Secret` (template, `String`, `JSON.stringify`, `Bun.inspect`, `inspect`, `structuredClone`, an `Error` with the secret as `cause` printed by `Bun.inspect`) hides the value, verifies **AC-8**.
- `generateKey()` passes `isKey`, and 31 bytes, 33 bytes, a missing prefix, and base64url text all fail it, verifies **AC-9**.
- A bad second previous key rejects with `previous key 2` in the message and no key text, verifies **AC-10**.
- Sign under `session`, verify under `session` and under `url`, flip one character of data and of the signature, and change only the unused bits of the last signature character (all 15 other spellings give `false`), verifies **AC-11**.
- A value sealed by a signer on key A opens on a signer with key B current and A previous, and fails on a signer with only B, verifies **AC-12**.
- Seal with `expiresIn: 60`, move the clock 59 and then 60 seconds, and feed a `sign` output over the same payload text to `open`, verifies **AC-13**.
- `secret()` twice gives the same text, another purpose gives another, and neither equals the key, verifies **AC-14**.
- A table of hostile inputs (`undefined`, `null`, a number, empty, no dot, three dots, wrong length, non ASCII, a valid signature over broken JSON, over a JSON array, and over an object with no `v`) never throws, verifies **AC-15**.
- `testSigner({ now })` round trips and honors the clock, verifies **AC-16**.
- The reference app spawned with no `APP_KEY` serves, and with `APP_KEY=short PORT=abc` exits 1 with both names and neither value on stderr, verifies **AC-17**.
- The outside view app imports both subpaths and type checks, and the root export has neither, verifies **AC-18**.

## Build plan

Ordered as a tracer bullet: the first three tasks run one thin thread from the environment to the booted reference app, and the rest thicken it.

1. [x] Move `standard-schema.ts` to `src/support/` (tier 0, with its `README.md`), keep the type exported from `ala-js/http`, and update the `http` README. Satisfies **AC-18**
2. [x] Create `src/config/` with `loadConfig` (steps 1, 3, 5 and a first issue format), `ConfigError`, `DeepReadonly`, the thrown error rules, the subpath export, and the README. Satisfies **AC-1**, **AC-2**, **AC-7**, **AC-19**
3. [x] Switch the reference app's `config.ts` and `main.ts` to `loadConfig` with `PORT` and `HOST` only, and update its tests to the list format. Satisfies **AC-17** (first part)
4. [x] Finish the issue rules: one line per name, validator order, scrubbing, secret names, and the full stop rule. Satisfies **AC-3**, **AC-4**, **AC-5**
5. [x] Add `environment.ts`: the `NODE_ENV` rule inside `loadConfig`, the `map` context, and `readEnvironment`. Satisfies **AC-6**
6. [x] Add `secret.ts`: `secret`, `isSecret`, `secretList`. Satisfies **AC-8**
7. [x] Create `src/signing/` with `keys.ts` (`generateKey`, `isKey`, `isKeyList`), `SigningError`, `createSigner`, `for`, `sign`, and `verify` with previous keys, plus the subpath export and the README. Satisfies **AC-9**, **AC-10**, **AC-11**, **AC-12**, **AC-15**
8. [x] Add `seal` and `open` with the injected clock. Satisfies **AC-13**, **AC-15**
9. [x] Add `secret()` and `previousSecrets()`. Satisfies **AC-14**
10. [x] Add `testKey` and `testSigner` to `ala-js/testing` and its README. Satisfies **AC-16**
11. [x] Add `APP_KEY` and `APP_PREVIOUS_KEYS` to the reference app's schema and `map`, with the spawn test for the bad key case. Satisfies **AC-17**
12. [x] Add both subpaths to the outside view check, probe `.env.development` with `NODE_ENV` unset, add an "Environment files" row to the Bun behaviors table in `docs/js-bun-idioms.md`, and run `bun run gate`. Satisfies **AC-18**

## Consequences

**Positive**:

- Config uses the same validator idea as routes, so there is one schema language in an app and nothing new in `ala-js`.
- A failed deploy shows every problem at once and the message is safe to paste anywhere.
- Scopes 021, 022, 029, 030, and 043 get signing, expiry, rotation, and purpose separation without designing any of it.
- An app with no sessions or signed tokens needs no key and loads none of the signing code.

**Negative / tradeoffs**:

- A secret setting's error says only `is missing.` or `is invalid.`, so the operator must look up the rule in the app's `config.ts` or docs.
- The name pattern is wide on purpose, so a harmless `CACHE_KEY_PREFIX`, `AUTHOR_NAME`, or `PUBLIC_URL` also gets fixed text. That is the safe direction, and it is not configurable.
- For a setting that is not secret, scrubbing is best effort. It skips values shorter than 4 characters and cannot catch a value the validator transformed before printing (`PORT=0070000` can print `70000`). Mark anything sensitive as secret.
- A throw inside the schema or `map` loses its message and stack, so a bug there has to be found by calling the function from a test.
- `signing` imports `config` for the `Secret` type, so the two tier 1 folders are coupled in one direction.
- Every signer call is async, because Web Crypto is. A handler that signs must await.
- Trying each previous key costs one HMAC per key on a failed verify. Keep the list short.
- The schema receives the whole environment, so a strict object schema fails on unrelated variables. The README says to use a plain object schema.

**Neutral**:

- `src/support/` now exists with one file. `ala-js/http` keeps its public names.
- Spec 0001's responsibility map gains a `signing` row and the `support` row is updated. The requirements folder name `packages/config` maps to `src/config/`, as that map already said.
- The startup message format of spec 0004 AC-11 changes from one line to a list.
- The key text has the same shape as a Laravel key, but signatures are not compatible with Laravel's.

## Follow-up

- [ ] Encryption is out of scope. The 32 byte key and the per purpose derivation already fit AES GCM, so an encrypter can be added under a new `encrypt` use without changing keys. Enroll a scope if one needs it.
- [ ] Scope 006: the logger should rely on `toJSON` so a `Secret` prints as `[redacted]`, and its tests should include a config object with a secret.
- [x] Scope 007: decide whether a provider receives the signer as a plain argument from `main.ts` or builds it from config. Decided in [spec 0008](../0008-application-lifecycle-and-providers/index.md): a `signing` provider builds it from config, when the first module signs something.
- [ ] Scope 014: `ala key:generate` prints `generateKey()`, and `readEnvironment` picks the CLI defaults.
- [ ] Scope 015: the scaffold writes `.env.example`, the `.gitignore` entry for `.env` files, and a generated `APP_KEY` only when the chosen starter signs something.
- [ ] Scopes 021, 022, 029, 043: fix one purpose name each (suggested `token`, `session`, `url`, and one per mail link kind) and add `createSigner` to the wiring.
- [ ] Scope 030: feed `Bun.CSRF` from `signer.for("csrf").secret()`, and decide whether to also accept `previousSecrets()` during a rotation.
- [ ] Scope 037: refuse `testKey` when the environment is `production`.
- [ ] Scope 039: decide whether the compiled binary should keep reading `.env` files from the working directory.
