# Review, main (uncommitted), 2026-12-06

**Reviewed by**: Sonnet 5.5 (fresh review pass; author model not stated)
**Scope**: 36 files (18 tracked changes, 17 untracked paths), uncommitted on main, scope 005 Configuration, spec 0006
**Verdict**: Approve with nits

## Summary

Adds `ala-js/config` (`loadConfig`, `Secret`, `ConfigError`, `readEnvironment`) and `ala-js/signing` (HKDF derived per-purpose HMAC signer, seal/open, derived secrets, rotation), moves the Standard Schema types to `support/`, adds `testKey` and `testSigner`, and moves the reference app onto `loadConfig`. The implementation matches spec 0006 closely and the security core is sound: key separation by use and purpose, strict canonical signature spelling, constant time verification delegated to Web Crypto, signature checked before any parse, and fixed text for secret settings and thrown errors. There are no blockers or majors. The findings below are edge cases where `loadConfig` and `seal` accept something they cannot honour, plus a few small design nits. I probed several of them at runtime (see each finding).

## Minor

### 🟡 `seal` can mint a token that `open` always rejects (huge `expiresIn`, bad clock), `packages/ala-js/src/signing/signer.ts:190-199`
**Problem**: `expiresIn` is checked only with `Number.isSafeInteger(x) && x > 0`, but the stored expiry is `floor(now()/1000) + expiresIn`. With `expiresIn = Number.MAX_SAFE_INTEGER - 10` the sum is not a safe integer, and `open` rejects it by its own `Number.isSafeInteger(e)` rule. Probed: `seal` succeeds and `open` returns `{ ok: false, reason: "invalid" }`. A `now()` that returns `NaN` (a broken injected clock) seals `"e":null`, which also never opens.
**Why it matters**: `seal` hands back a value that looks valid and can never be used. The failure shows up later, in `open`, with no hint of the cause. The most plausible trigger is a caller who means "effectively never expires".
**Suggested fix**: After computing the expiry, require `Number.isSafeInteger(expiry)` and reject with `invalid_expiry` (or cap `expiresIn`). Consider rejecting a non finite `now()` result the same way. Add a test for the upper bound.

### 🟡 Malformed validator output escapes the "only ConfigError" contract, `packages/ala-js/src/config/load.ts:66-83`
**Problem**: Only the `validate` call is inside a `try`. Step 4 (`nameOf`, `String(issue.message)`, `issue.path?.[0]`) runs unguarded on validator data. Probed: `issues: [null]` throws a raw `TypeError: null is not an object (evaluating 'issue.path')`. An issue whose `message.toString()` throws escapes as a raw `Error` carrying the thrown text (probed: `boom hunter2hunter2` came out verbatim). A validator that returns `undefined` is treated as success and `map(undefined)` is called (line 89).
**Why it matters**: The README and spec say `ConfigError` is the only error `loadConfig` throws, and AC-19 is built on the idea that a thrown value's message may repeat a secret. A buggy or exotic validator, or a custom Standard Schema wrapper, can bypass that guarantee, and `main.ts` would then print the raw message. This is unlikely with Valibot, Zod, or ArkType, so it is not a major.
**Suggested fix**: Wrap the issue formatting in the same `schema_threw` handling (drop the thrown value, keep the class name). Treat a result that is neither an object with `issues` nor an object with `value` as `schema_threw`.

### 🟡 An async `map` is silently accepted, `packages/ala-js/src/config/load.ts:87-94`
**Problem**: `map` is typed to return `T`, but `T` can be a `Promise`. Probed: `map: async () => 1` returns `Promise { <resolved> }` as the config. `deepFreeze` skips it (non plain prototype), and a rejection inside it is an unhandled rejection that bypasses `map_threw`.
**Why it matters**: The loader promises synchronous, validated startup, and AC-7 guards the schema for exactly this reason. The `map` side has no equivalent guard, and the failure mode is a rejected promise whose message may contain a value.
**Suggested fix**: Apply the `isThenable` check to the `map` result, attach a no-op rejection handler, and throw `map_threw`, or document and type it away.

### 🟡 Untested edges around the above, `packages/ala-js/src/signing/signing.test.ts:216`, `packages/ala-js/src/config/config.test.ts`
**Problem**: The `expiresIn` test list stops at `MAX_SAFE_INTEGER + 1`, so the sum overflow is not covered. No test covers a validator that returns malformed issues or `undefined`, or an async `map`. No test covers two concurrent first calls to `verify` on a fresh purpose.
**Suggested fix**: Add these after the fixes above.

## Nits

- ⚪ `packages/ala-js/src/signing/signer.ts:56-70`, `once` is more machinery than needed. Two concurrent first calls both run HKDF, which is harmless. A plain cached promise cleared on rejection would be shorter. The behaviour is spec'd, so this is optional.
- ⚪ `packages/ala-js/src/signing/signer.ts:135-137`, `check` catches every error, including a failed key derivation, and answers `false`. That is right for hostile input (AC-15) but makes a systemic crypto failure look like "every signature is bad". Consider logging nothing but narrowing the `try` to the input handling, so only derivation and verify failures are swallowed deliberately.
- ⚪ `packages/ala-js/src/signing/signer.ts:152-162`, `purposes` and the derived keys per purpose are never evicted. The README says purposes are fixed strings, which is enough, but a one line "never build a purpose from request data" in the JSDoc of `for` would protect the cache.
- ⚪ `packages/ala-js/src/signing/signer.ts:186-204`, `seal` of an object that contains a `Secret` seals `"[redacted]"` (probed). The types forbid it, so this is runtime only. A one line README note under "Things to know" would help.
- ⚪ `packages/ala-js/src/config/load.ts:36`, the secret name pattern is wide (`PASS` matches `PASSIVE_MODE`, `KEY` matches `CACHE_KEY_TTL`, `URL$` matches `PUBLIC_URL`). It is documented and fail safe, but the operator loses the rule text for those settings. The `secrets` option cannot opt a name out. Worth a follow up if it bites.
- ⚪ `packages/ala-js/src/config/secret.ts:52-58`, `splitList` is a one use helper wrapped around `secretList`. The comment mentions `isKeyList` sharing, but `isKeyList` calls `secretList`, so the indirection can go.
- ⚪ `packages/ala-js/src/config/secret.ts:12`, two distinct `Secret` objects compare equal under `toEqual` and `Bun.deepEquals` (documented in the config README). A test such as `expect(config.key).toEqual(secret("wrong"))` passes silently. Nothing to change now, but it is a known footgun for later scopes' tests.
- ⚪ `apps/reference/config.ts:49-50`, `...(env === undefined ? {} : { env })` is unnecessary because `LoadConfigOptions.env` already accepts `undefined`. The `KEY_RULE` messages on `APP_KEY` and `APP_PREVIOUS_KEYS` are never printed (secret settings use fixed text), so they are dead text kept only to avoid validator defaults.
- ⚪ `packages/ala-js/src/testing/test-signer.ts:11`, `testKey` is a public, valid key and `createSigner` has no way to refuse it in production. `ala-js/testing` imports `bun:test`, which makes accidental production use unlikely, so no change is needed. It is worth remembering when scope 021 or 022 reads `APP_KEY`.

## Strengths

- The signer's design is careful: HKDF with a versioned `info` string per use and purpose, so sign, seal, and secret keys never collide. Keys are non extractable, key bytes are zeroed after import, signatures verify only in canonical form through `crypto.subtle.verify`, and `open` checks the signature before decoding or parsing. Shared frozen `INVALID` and `EXPIRED` results avoid allocation on hostile input.
- Secret handling is thorough and checked at runtime: `Secret` hides itself on `toString`, `toJSON`, `util.format` (`%s %o %O %j`), `Bun.inspect`, nested objects, and `structuredClone`. The brand check is a private field, not a spoofable property.
- Scrubbing is correct on the cases that usually break it: one alternation pass with the longest value first (no tail left from a prefix secret), regex escaping, JSON escaped forms, and a real Valibot test where the default message repeats the received value.
- Error text for thrown schemas and `map` drops the thrown message and `cause` on purpose, which closes a common leak path. The reference app's boot test checks both names and neither value, with no stack trace.
- The package and boundary conventions are followed: named exports, `.ts` imports, a README with `Tier:` and the six facts per folder, the `support/` move with no public name change, and an outside view check that the root export carries neither new subpath.

## Test coverage

Strong for a first slice: the config tests cover loading, empty values, issue format and order, scrubbing, secret names, `NODE_ENV`, async and throwing schemas, and every print path of a `Secret`. The signing tests cover key format, creation errors, purposes, canonical signatures, rotation, injected clock expiry, forged seals, hostile input, and derived secrets. The gaps are the edges listed under Minor (expiry overflow, malformed validator output, async `map`, concurrent first use).

## Resolution (2026-12-06)

The three minor code findings and their test gap are fixed in the working tree:

- `seal` now rejects with `invalid_expiry` when the computed expiry is not a safe integer (a huge `expiresIn`, or a `now` that is not a number). Test: `signing.test.ts`, "an expiry past the safe integer range…".
- Malformed validator output no longer escapes as a raw error. A result that is not an object, an issue that is not an object, a message that is not a non empty string, and any getter that throws all print `is invalid.` (or the name `config`), with the thrown value dropped. Tests: `config.test.ts`, "loadConfig: malformed validator output".
- A `map` that returns a promise now throws `ConfigError` with the new code `async_map`, after an empty rejection handler is attached. Test: `config.test.ts`, "loadConfig: async map".

Spec 0006 (AC-7, the loadConfig steps, the issue rules, and the seal rules) and both READMEs record the new behavior. The nits are left as they are.
