Tier: 1

# signing

One application key, a list of earlier keys for rotation, and one signer built on Web Crypto, shared by every later scope that signs (spec 0006). A sealed value is signed, not encrypted: anyone who holds it can read the payload, so never seal a secret.

## Responsibility

Turns the application key into a separate key for every purpose (`session`, `token`, `url`, `csrf`, and so on) and every use (signing, sealing, derived secrets), with HKDF and SHA-256, so a signature made for one never passes for another. New output always uses the current key. Checking accepts the current key and then each previous key, which is how a key rotates without logging everyone out. Scopes 021, 022, 029, 030, and 043 use this signer and invent no signing of their own.

An app that does not import `ala-js/signing` loads none of this. The root export `ala-js` does not export it again.

## Public API

Exported from the subpath `ala-js/signing`:

- `generateKey()`: a fresh key, `base64:` plus the standard padded base64 of 32 random bytes.
- `isKey(value)`: true only for that exact shape in its canonical spelling. `isKeyList(value)`: true when every part of a comma separated string is a key.
- `createSigner({ key, previousKeys?, now? })`: takes `Secret<string>` keys (previous keys newest first) and resolves to a `Signer`. A bad key rejects with `SigningError` code `invalid_key`, naming `the current key` or `previous key N`, and never any part of a key. `now` returns milliseconds and defaults to `Date.now`.
- `signer.for(purpose)`: a `PurposeSigner`, one cached object per purpose. The purpose matches `/^[a-z][a-z0-9._:-]{0,63}$/`, else `invalid_purpose`. It is a fixed string in code, never user input.
  - `sign(data)`: a 43 character base64url HMAC SHA-256 signature. `verify(data, signature)`: `true` or `false`, never a throw.
  - `seal(value, { expiresIn? })`: packs a JSON value and an optional expiry (whole seconds) into `<payload>.<signature>`. An expiry that would pass 2^53 seconds, or a `now` that is not a number, rejects with `invalid_expiry`. `open(sealed)`: `{ ok: true, value }`, or `{ ok: false, reason: "expired" | "invalid" }`, never a throw. The signature is checked before anything is parsed.
  - `secret()`: a `Secret<string>` derived from the current key and the purpose (for example to feed `Bun.CSRF`). `previousSecrets()`: the same for each previous key.
- `SigningError` with `code` (`invalid_key`, `invalid_purpose`, `invalid_expiry`, `invalid_value`), and the types `Signer`, `PurposeSigner`, `CreateSignerOptions`, `SealOptions`, `JsonValue`, `OpenResult`, `SigningErrorCode`, and `Secret`.

```ts
import { createSigner } from "ala-js/signing";

const signer = await createSigner({ key: config.key, previousKeys: config.previousKeys });
const link = await signer.for("url").seal({ file: "a.pdf" }, { expiresIn: 600 });
const result = await signer.for("url").open(link);
```

Things to know:

- Sealing follows `JSON.stringify`, so a round trip can lose information: a nested `undefined` is dropped, `NaN` becomes `null`, and a `Date` becomes a string. A top level `undefined`, function, symbol, `BigInt`, or cycle rejects with `invalid_value`.
- Rotation: put the old `APP_KEY` at the front of `APP_PREVIOUS_KEYS`, set a new `APP_KEY`, and remove the old key once everything signed with it has expired. Removing a key from both places rejects its output at once, which is the response to a leaked key. Each previous key costs one HMAC on a failed check, so keep the list short.
- Use one key per environment. A key shared by staging and production makes a token from one valid in the other.
- Every call is async, because Web Crypto is.
- The key text has the same shape as a Laravel key, but signatures are not compatible with Laravel's.

## Dependencies

- `config`: the `Secret` type and `secret`, `isSecret`, `secretList`.

## Contracts

None. The signer is not an adapter behind a contract: nothing outside the process is involved, so it has no fake and no conformance suite. Tests use a real signer through `testSigner` from `ala-js/testing`.

## Testing requirements

`signing.test.ts` covers the key format, signer creation errors, sign and verify by purpose, the one canonical signature spelling, rotation, seal and open with an injected clock, a forged seal made from a `sign` output, hostile input that must never throw, derived secrets, and the test signer.

## Compatibility policy

First sliced by spec 0006. The derivation is versioned (`ala:v1:<use>:<purpose>`): a new format means `v2`, which gives new derived keys, so old and new output can never be confused. The key format, the output formats, and the error codes are user facing; change them only with a changelog entry and a migration note.
