Tier: 1

# config

Settings and environment values, read once at startup and handed to the rest of the app in typed, frozen form, with secrets kept out of every message (spec 0006).

## Responsibility

`loadConfig` checks the environment against the app's own schema a single time, written with any Standard Schema validator (Valibot, Zod, ArkType). It reports every problem at once in one message that is safe to paste into a ticket, then calls the app's `map` and returns the result deep frozen. `secret()` wraps a value so that printing, logging, or serializing it gives `[redacted]`. The rest of the app never reads the environment: config reaches services as plain arguments (spec 0003, W1 to W7).

An app that does not import `ala-js/config` loads none of this. The root export `ala-js` does not export it again, and importing the subpath reads no environment variable.

## Public API

Exported from the subpath `ala-js/config`:

- `loadConfig({ schema, map, env?, secrets? })`: synchronous. Copies `env` (default `Bun.env`) without empty values, validates it with `schema`, calls `map(values, { environment })` once, and returns the result as `DeepReadonly<T>`, frozen through plain objects and arrays. A `Secret`, a `Date`, or any class instance is left as it is.
- `readEnvironment(env?)`: the `Environment` from `NODE_ENV` alone, for code that runs before config loads (such as the CLI).
- `secret(value)`, `isSecret(value)`, `secretList(value)`: wrap a value, recognize a wrapped value, and wrap each part of a comma separated value (split, trim, drop empty parts).
- `ConfigError` with `code` (`invalid`, `async_schema`, `schema_threw`, `map_threw`, `async_map`) and `issues` (one `{ name, message }` per setting).
- Types: `Environment` (`"development" | "test" | "production"`), `LoadConfigOptions`, `Secret`, `ConfigIssue`, `ConfigErrorCode`, `DeepReadonly`, and `StandardSchemaV1`.

```ts
import { loadConfig, secret } from "ala-js/config";
import * as v from "valibot";

export const config = loadConfig({
  schema: v.object({ PORT: v.optional(v.string(), "3000"), API_TOKEN: v.string() }),
  map: (values, { environment }) => ({ environment, port: Number(values.PORT), token: secret(values.API_TOKEN) }),
});
```

Rules the signatures do not show:

- An empty value (`PORT=`) counts as unset, so a schema default applies.
- The schema receives the whole environment. Use a plain object schema that ignores unknown keys, never a strict one.
- `NODE_ENV` unset or empty is `development`. Any value other than `development`, `test`, or `production` (case sensitive) is the first issue.
- The message is `Invalid configuration:` and then one line per setting, `  NAME: text`, in the order the validator first reported each name. The name is the first path segment, or `config`.
- A setting is secret when it is listed in `secrets` or its name matches `/KEY|SECRET|TOKEN|PASS|CREDENTIAL|AUTH|PRIVATE|DSN|URL$/i`. A secret setting's line is always `is missing.` or `is invalid.`, never the validator's text. The pattern is wide on purpose (`PUBLIC_URL` is secret too).
- For other settings the validator's text is scrubbed: every received value of 4 characters or more, from the setting itself and from every secret setting, raw and JSON escaped, becomes `[redacted]`. This is best effort, because a validator that prints a transformed value is not caught. Mark anything sensitive as secret.
- An async schema throws `async_schema`, and a `map` that returns a promise throws `async_map`. Validator output that breaks the Standard Schema shape (no result object, an issue that is not an object, a message that is not a string, a getter that throws) prints `is invalid.`, never a value. A schema or `map` that throws gives `schema_threw` or `map_threw` with the thrown class name only, never its message. To debug a failing `map`, call it from a test.

A `Secret` protects against accidents, not against code that calls `reveal()`. Treat every `reveal()` as the place to look in a review. `toEqual` and `Bun.deepEquals` see any two `Secret` objects as equal, so compare `reveal()` results in tests.

## Dependencies

- `support`: the `StandardSchemaV1` type.

## Contracts

None. Config is not an adapter behind a contract: nothing outside the process is involved, so it has no fake and no conformance suite. Tests pass an `env` record.

## Testing requirements

`config.test.ts` covers loading, empty values, the issue format and order, scrubbing, secret names, the environment rule, async and throwing schemas, a throwing `map`, and every printing path of a `Secret`. `apps/reference/config.test.ts` covers a real Valibot schema, including a default message that repeats the received value, and `apps/reference/main.test.ts` spawns the real boot with a bad key and a bad port.

## Compatibility policy

First sliced by spec 0006, which replaced the one line startup message of spec 0004 with the list format. The message format, the secret name pattern, and the error codes are user facing; change them only with a changelog entry. Adding an optional option is a minor change; removing or narrowing one is breaking and needs a migration note.
