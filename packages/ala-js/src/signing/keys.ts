// The application key format (spec 0006, AC-9): `base64:` followed by the
// standard, padded base64 of exactly 32 bytes, in its one canonical spelling.

import { secretList } from "../config/index.ts";

const PREFIX = "base64:";
const KEY_SHAPE = /^base64:[A-Za-z0-9+/]{43}=$/;
/** The number of bytes in an application key. */
export const KEY_BYTES = 32;

/** A fresh application key from `crypto.getRandomValues`. */
export function generateKey(): string {
  return PREFIX + crypto.getRandomValues(new Uint8Array(KEY_BYTES)).toBase64();
}

/** True only for `base64:` plus the canonical base64 of 32 bytes. */
export function isKey(value: unknown): value is string {
  if (typeof value !== "string" || !KEY_SHAPE.test(value)) return false;
  const text = value.slice(PREFIX.length);
  return Uint8Array.fromBase64(text).toBase64() === text;
}

/** True when every part of a comma separated string is a key (split, trim, drop empty, as `secretList`). */
export function isKeyList(value: unknown): value is string {
  return typeof value === "string" && secretList(value).every((part) => isKey(part.reveal()));
}

/** The 32 bytes of a key that passed `isKey`. */
export function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.fromBase64(key.slice(PREFIX.length));
}
