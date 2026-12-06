// SigningError and its exact messages (spec 0006, "The exact error messages").
// A message never contains any part of a key or a value.

/** What kind of mistake a `SigningError` reports. */
export type SigningErrorCode =
  "invalid_key" | "invalid_purpose" | "invalid_expiry" | "invalid_value";

/** Every error the signer throws or rejects with. */
export class SigningError extends Error {
  readonly code: SigningErrorCode;

  constructor(code: SigningErrorCode, message: string) {
    super(message);
    this.name = "SigningError";
    this.code = code;
  }
}

/** `which` is `the current key` or `previous key N`, counted from 1. */
export const invalidKey = (which: string) =>
  new SigningError(
    "invalid_key",
    `Invalid signing key: ${which} must be base64: followed by 32 bytes.`,
  );

export const invalidPurpose = () =>
  new SigningError(
    "invalid_purpose",
    "Invalid signing purpose: use lowercase letters, digits, and . _ : - with a letter first, at most 64 characters.",
  );

export const invalidExpiry = () =>
  new SigningError(
    "invalid_expiry",
    "Invalid expiry: expiresIn must be a positive whole number of seconds.",
  );

export const invalidValue = () =>
  new SigningError("invalid_value", "Invalid value: only JSON values can be sealed.");
