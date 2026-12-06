# 0006. Configuration: rationale

The decision record for [spec 0006](./index.md). A build does not need this file.

## Context

FR-001 asks for configuration loading and environment management, and the security requirements ask for secret management. Scope 005 adds four concrete demands. Settings are validated once at startup and injected in typed form. A missing required setting stops startup with a clear message. A secret never appears in a log or an error. One application key with a rotation list backs a single signer that tokens (021), session cookies (022), temporary URLs (029), CSRF (030), and the auth starter (043) all share.

Several things are already fixed. `ala-js` has no runtime dependency, so it cannot ship a validator. Spec 0003 says config reaches services as plain arguments, with no global object and no string lookup. Spec 0004 left a small `loadConfig` in the reference app that reads `PORT` and `HOST` with Valibot, reports only the first problem, and stays safe only because every check carries a hand written message. The deployment target is a single file executable, so nothing can be discovered by scanning folders at run time. Bun already loads `.env` files and sets `NODE_ENV` for tests.

Three forces pull against each other. Safety: a validator's default message often repeats the value it received, and the value may be a password. Helpfulness: an operator fixing a deploy wants every problem and its rule at once. Ceremony: the starter with SQLite and no sessions must boot with no key and no extra concepts.

The signer has its own risk. Four features will sign with one key. If a signature made for one feature is accepted by another, a harmless value such as a signed file path becomes a forged session. That has to be impossible by construction, not by each later scope remembering a rule.

The engineer answered every design question in the interview on 2026-12-06 and took the recommended pick each time.

## Options considered

### Option 1: a Standard Schema loader, a `Secret` wrapper, and a separate signing folder with derived keys

The app passes any Standard Schema validator and a `map` function. Ala validates once, formats every issue safely, and freezes the result. `secret()` hides a value from every printing path. A new `ala-js/signing` derives one key per purpose from the application key with HKDF.

**Pros**:

- One schema language in the app, the same one routes use, and zero new dependencies.
- Value safety does not depend on the app author writing a message for every check.
- Purpose separation is structural: there is no way to sign without naming a purpose.

**Cons**:

- Ala cannot know a setting is secret from the schema alone, so it needs a name list and a name pattern beside it.
- An app with no validator installed has to add one before it can load config.
- Scrubbing is a best effort on text Ala did not write.

### Option 2: built in env helpers

Ala ships small readers such as `env.port("PORT", 3000)` and `env.secret("APP_KEY")`, in the AdonisJS style, and `defineConfig` collects their errors.

**Pros**:

- No validator library is needed, and `env.secret` marks a secret at the point it is read.
- Every message is written by Ala, so nothing needs scrubbing.

**Cons**:

- A second validation language beside Standard Schema, which Ala then has to grow (enums, URLs, lists, durations) one request at a time.
- Custom rules still need an escape hatch to a real validator, which brings the leak problem back.

### Option 3: framework owned config files

Laravel style: a `config/` folder with one file per area, known keys such as `database.default`, and lookup by dotted string.

**Pros**:

- Most familiar to a Laravel developer, and every capability has an obvious place for its settings.

**Cons**:

- Discovery by folder scan conflicts with the single file executable, and string lookup loses types.
- It contradicts the wiring rule, where a provider receives its own config as an argument.

### Option 4: keep config in the app and ship only the signer

Leave `loadConfig` as app code, as in spec 0004, and give 005 only the signing half.

**Pros**:

- The smallest framework surface.

**Cons**:

- Every app writes its own error collection and its own value safety, and most will get the second one wrong.
- The scope's "validated once, clear message, secrets never in errors" would be a documentation promise, not a tested behavior.

## Rationale

Option 1 answers all three forces with the least new surface. The zero dependency rule and the route design already made Standard Schema the one validation interface in Ala, so using it for config costs the app nothing it does not already have, where option 2 would start a second, permanently incomplete validator. The safety force is the reason config cannot stay app code (option 4): the skeleton is safe only by discipline, and the first forgotten message prints a password. Moving the formatting into Ala makes safety the default, and the scrub plus fixed text for secret names covers the two ways a value reaches a message. Option 3 fails on facts already decided: static imports for the compiled binary and plain argument wiring.

The choices inside option 1 follow the same reasoning. All problems in one message, because a deploy with five missing variables should not take five restarts. `NODE_ENV` with three fixed values, because Bun already keys its `.env` files and its test runner on it, and a second variable could disagree with it. An explicit secret list plus a name pattern, because forgetting to list a name is the likely mistake and the pattern fails in the safe direction. The runner up, a list alone, is cleaner but leaves that mistake open. A synchronous `loadConfig`, because config is read before anything async exists and an async schema there is almost always an error. The runner up, awaiting it, would make every `config.ts` export a promise.

For the signer, HKDF per purpose was chosen over prefixing the purpose to the signed text, because derivation also yields an independent secret that `Bun.CSRF` can take directly, and because a separate `seal` use closes the gap where a raw signature could stand in for a sealed value. Trying each previous key keeps signatures short and exposes nothing about the keys, and the list is short by nature. The runner up, a key identifier in the output, pays off only with many old keys. `open` returns a result with a reason because a forged cookie is an expected input, not a crash, and a session wants to log expired and forged differently. The signer lives in its own folder so a capability that only signs does not import the folder whose job is reading settings. Tests use the real signer on a fixed key with an injected clock, because a fake that does not sign would make tamper and expiry tests check the fake.

The key format copies Laravel's shape on purpose. The length check guarantees real entropy, which a free form passphrase does not, and the audience recognises it. Encryption was left out because no requirement asks for it yet, and the key and derivation already leave room for it.

### Evidence: Bun probes

Run on Bun 1.4.5 on 2026-12-06 in a scratch folder with `.env`, `.env.local`, `.env.test`, and `.env.production`:

- `bun file.ts` with `NODE_ENV` unset: `.env` and `.env.local` load, and `Bun.env.NODE_ENV` is `undefined`.
- `NODE_ENV=production` with shell variables set: `.env.production` overrides `.env`, and a shell variable overrides both.
- `bun test`: `NODE_ENV` is `test`, `.env.test` loads, and `.env.local` does not.
- A binary from `bun build --compile` run in that folder reads the same `.env` files.
- `NAME=` in a file gives `""`.
- `Bun.env === process.env` is `true`.
- `crypto.subtle` imports 32 raw bytes as an HKDF key, derives an HMAC SHA-256 key and 256 raw bits, signs to 32 bytes, and verifies. `Uint8Array.prototype.toBase64` with `{ alphabet: "base64url", omitPadding: true }` and `Uint8Array.fromBase64` exist.
- A class with a private field, `toString`, `toJSON`, and the `nodejs.util.inspect.custom` method prints as redacted through `console.log`, a template string, `JSON.stringify`, `Bun.inspect`, and `inspect`, and `structuredClone` returns an empty object.

### Evidence: cross check

A read only review on another model ran on 2026-12-06, and the engineer chose to apply its recommended fixes. What it changed:

- It probed that scrubbing cannot catch a value the validator has transformed (`PORT=0070000` printed `70000`). The engineer kept the scrub for ordinary settings, widened the secret name pattern, and the spec now calls the scrub best effort. The runner up was fixed text unless the app opts a setting in.
- It probed that an error thrown inside the schema or `map` (for example from `JSON.parse`) repeats its input. Both are now replaced by fixed text (AC-19).
- It probed that 16 spellings of one signature verified, because the last base64url character has 4 unused bits. `verify` and `isKey` now accept only the canonical spelling.
- It asked for exact error texts, one meaning for "setting name", one shared key list rule, a real `DeepReadonly` type, and optional fields that accept `undefined`. All are in the build spec.
- It confirmed the rest of the signing design: HKDF with a zero salt, one key per purpose and use, signing the encoded payload, and checking the signature before parsing.
- It suggested deferring `secret()`, `previousSecrets()`, and `readEnvironment` until scopes 014 and 030. They stay, because the engineer chose the derived secret in the interview and each is a few lines on code that exists anyway.
