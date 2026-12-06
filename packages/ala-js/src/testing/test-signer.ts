// The test key and signer (spec 0006, AC-16): a real signer on a constant,
// clearly fake key, with an injectable clock so expiry tests never wait.

import { secret } from "../config/index.ts";
import { createSigner, type Signer } from "../signing/index.ts";

/**
 * `base64:` plus the base64 of the 32 ASCII bytes `ala-test-key-not-for-production!`.
 * It is public, so never use it outside tests.
 */
export const testKey = "base64:YWxhLXRlc3Qta2V5LW5vdC1mb3ItcHJvZHVjdGlvbiE=";

/** A real signer on `testKey`. `now` returns milliseconds and defaults to `Date.now`. */
export function testSigner(options?: {
  readonly now?: (() => number) | undefined;
}): Promise<Signer> {
  return createSigner({ key: secret(testKey), now: options?.now });
}
