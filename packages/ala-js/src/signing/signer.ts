// The shared signer (spec 0006, AC-10 to AC-15): one application key plus
// earlier keys for rotation, and a separate HKDF derived key for every purpose
// and use, so output made for one never passes for another. Web Crypto only.

import { isSecret, secret, type Secret } from "../config/index.ts";
import { invalidExpiry, invalidKey, invalidPurpose, invalidValue } from "./errors.ts";
import { isKey, keyBytes } from "./keys.ts";

export interface CreateSignerOptions {
  readonly key: Secret<string>;
  /** Newest first. Used only to verify. */
  readonly previousKeys?: readonly Secret<string>[] | undefined;
  /** Milliseconds since the epoch. Defaults to `Date.now`. */
  readonly now?: (() => number) | undefined;
}

/** Hands out one signer per purpose. */
export interface Signer {
  for(purpose: string): PurposeSigner;
}

export type JsonValue =
  string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };

export type OpenResult =
  | { readonly ok: true; readonly value: JsonValue }
  | { readonly ok: false; readonly reason: "invalid" | "expired" };

export interface SealOptions {
  /** Whole seconds from now. */
  readonly expiresIn?: number | undefined;
}

/** Signs, seals, and derives secrets for one purpose. */
export interface PurposeSigner {
  sign(data: string | Uint8Array): Promise<string>;
  verify(data: string | Uint8Array, signature: unknown): Promise<boolean>;
  seal(value: JsonValue, options?: SealOptions): Promise<string>;
  open(sealed: unknown): Promise<OpenResult>;
  secret(): Promise<Secret<string>>;
  previousSecrets(): Promise<readonly Secret<string>[]>;
}

type Use = "sign" | "seal" | "secret";

const PURPOSE = /^[a-z][a-z0-9._:-]{0,63}$/;
const SIGNATURE = /^[A-Za-z0-9_-]{43}$/;
const SALT = new Uint8Array(32);
const encoder = new TextEncoder();
const INVALID: OpenResult = Object.freeze({ ok: false, reason: "invalid" });
const EXPIRED: OpenResult = Object.freeze({ ok: false, reason: "expired" });

const toBase64url = (bytes: Uint8Array) =>
  bytes.toBase64({ alphabet: "base64url", omitPadding: true });

/** Caches a promise only once it has resolved, so one failure is not remembered. */
function once<T>(make: () => Promise<T>): () => Promise<T> {
  let cached: Promise<T> | undefined;
  return () => {
    if (cached !== undefined) return cached;
    const pending = make();
    pending.then(
      () => {
        cached = pending;
      },
      () => {},
    );
    return pending;
  };
}

const hkdf = (use: Use, purpose: string) => ({
  name: "HKDF",
  hash: "SHA-256",
  salt: SALT,
  info: encoder.encode(`ala:v1:${use}:${purpose}`),
});

const deriveHmac = (base: CryptoKey, use: "sign" | "seal", purpose: string) =>
  crypto.subtle.deriveKey(
    hkdf(use, purpose),
    base,
    { name: "HMAC", hash: "SHA-256", length: 256 },
    false,
    ["sign", "verify"],
  );

const deriveSecret = async (base: CryptoKey, purpose: string) =>
  secret(
    toBase64url(new Uint8Array(await crypto.subtle.deriveBits(hkdf("secret", purpose), base, 256))),
  );

/** The 32 signature bytes of a canonical 43 character base64url string, else undefined. */
function signatureBytes(signature: unknown): Uint8Array<ArrayBuffer> | undefined {
  if (typeof signature !== "string" || !SIGNATURE.test(signature)) return undefined;
  const bytes = Uint8Array.fromBase64(signature, { alphabet: "base64url" });
  return toBase64url(bytes) === signature ? bytes : undefined;
}

function dataBytes(data: unknown): Uint8Array<ArrayBuffer> | undefined {
  if (typeof data === "string") return encoder.encode(data);
  if (data instanceof Uint8Array) return new Uint8Array(data);
  return undefined;
}

/** Imports one key as a non extractable HKDF base key. */
async function importKey(key: string): Promise<CryptoKey> {
  const bytes = keyBytes(key);
  try {
    return await crypto.subtle.importKey("raw", bytes, "HKDF", false, ["deriveKey", "deriveBits"]);
  } finally {
    bytes.fill(0);
  }
}

type LazyKey = () => Promise<CryptoKey>;

const hmac = async (key: LazyKey, data: Uint8Array<ArrayBuffer>) =>
  toBase64url(new Uint8Array(await crypto.subtle.sign("HMAC", await key(), data)));

/** Tries the current key, then each previous one. Never throws. */
const check = async (
  keys: readonly LazyKey[],
  data: unknown,
  signature: unknown,
): Promise<boolean> => {
  try {
    const sig = signatureBytes(signature);
    const bytes = dataBytes(data);
    if (sig === undefined || bytes === undefined) return false;
    for (const key of keys) {
      if (await crypto.subtle.verify("HMAC", await key(), sig, bytes)) return true;
    }
    return false;
  } catch {
    return false;
  }
};

/** Checks every key, current first, then imports them. Rejects with `invalid_key` on the first bad one. */
export async function createSigner(options: CreateSignerOptions): Promise<Signer> {
  const keys = [options.key, ...(options.previousKeys ?? [])];
  const texts = keys.map((key, index) => {
    const which = index === 0 ? "the current key" : `previous key ${index}`;
    if (!isSecret(key)) throw invalidKey(which);
    const text = key.reveal();
    if (!isKey(text)) throw invalidKey(which);
    return text;
  });
  const bases = await Promise.all(texts.map(importKey));
  const now = options.now ?? Date.now;
  const purposes = new Map<string, PurposeSigner>();

  return Object.freeze({
    for(purpose: string): PurposeSigner {
      if (typeof purpose !== "string" || !PURPOSE.test(purpose)) throw invalidPurpose();
      let signer = purposes.get(purpose);
      if (signer === undefined) {
        signer = purposeSigner(bases, purpose, now);
        purposes.set(purpose, signer);
      }
      return signer;
    },
  });
}

function purposeSigner(
  bases: readonly CryptoKey[],
  purpose: string,
  now: () => number,
): PurposeSigner {
  const signKeys = bases.map((base) => once(() => deriveHmac(base, "sign", purpose)));
  const sealKeys = bases.map((base) => once(() => deriveHmac(base, "seal", purpose)));
  const secrets = bases.map((base) => once(() => deriveSecret(base, purpose)));
  const [currentSign, currentSeal, currentSecret] = [signKeys[0]!, sealKeys[0]!, secrets[0]!];

  return Object.freeze({
    async sign(data: string | Uint8Array) {
      const bytes = dataBytes(data);
      if (bytes === undefined) throw new TypeError("sign() takes a string or a Uint8Array.");
      return hmac(currentSign, bytes);
    },

    verify: (data: string | Uint8Array, signature: unknown) => check(signKeys, data, signature),

    async seal(value: JsonValue, options?: SealOptions) {
      const kind = typeof value;
      if (value === undefined || kind === "function" || kind === "symbol") throw invalidValue();
      const expiresIn = options?.expiresIn;
      if (expiresIn !== undefined && !(Number.isSafeInteger(expiresIn) && expiresIn > 0)) {
        throw invalidExpiry();
      }
      // A clock that is not a number, or a sum past 2^53, would give an expiry
      // that open always rejects, so seal refuses it instead.
      const expiry = expiresIn === undefined ? undefined : Math.floor(now() / 1000) + expiresIn;
      if (expiry !== undefined && !Number.isSafeInteger(expiry)) throw invalidExpiry();
      let json: string;
      try {
        json =
          expiry === undefined
            ? JSON.stringify({ v: value })
            : JSON.stringify({ v: value, e: expiry });
      } catch {
        throw invalidValue();
      }
      const payload = toBase64url(encoder.encode(json));
      return `${payload}.${await hmac(currentSeal, encoder.encode(payload))}`;
    },

    async open(sealed: unknown): Promise<OpenResult> {
      try {
        if (typeof sealed !== "string") return INVALID;
        const dot = sealed.lastIndexOf(".");
        if (dot === -1) return INVALID;
        const payload = sealed.slice(0, dot);
        // The signature is checked before anything is decoded or parsed.
        if (!(await check(sealKeys, payload, sealed.slice(dot + 1)))) return INVALID;
        const json = new TextDecoder("utf-8", { fatal: true }).decode(
          Uint8Array.fromBase64(payload, { alphabet: "base64url" }),
        );
        const parsed: unknown = JSON.parse(json);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return INVALID;
        if (!Object.hasOwn(parsed, "v")) return INVALID;
        const { v, e } = parsed as { v: JsonValue; e?: unknown };
        if (Object.hasOwn(parsed, "e")) {
          if (!Number.isSafeInteger(e)) return INVALID;
          if (Math.floor(now() / 1000) >= (e as number)) return EXPIRED;
        }
        return Object.freeze({ ok: true, value: v });
      } catch {
        return INVALID;
      }
    },

    secret: () => currentSecret(),

    previousSecrets: async () => Object.freeze(await Promise.all(secrets.slice(1).map((s) => s()))),
  });
}
