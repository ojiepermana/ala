// The shared signer (spec 0006, AC-9 to AC-16).

import { describe, expect, test } from "bun:test";
import { secret } from "../config/index.ts";
import { testKey, testSigner } from "../testing/index.ts";
import {
  SigningError,
  createSigner,
  generateKey,
  isKey,
  isKeyList,
  type JsonValue,
} from "./index.ts";

const keyOf = (bytes: Uint8Array) => `base64:${bytes.toBase64()}`;
const keyA = keyOf(new Uint8Array(32).fill(1));
const keyB = keyOf(new Uint8Array(32).fill(2));
const signerOn = (key: string, previous: string[] = [], now?: () => number) =>
  createSigner({ key: secret(key), previousKeys: previous.map((k) => secret(k)), now });

/** Seals any payload text by deriving the seal key exactly as spec 0006 fixes it. */
async function sealedBy(key: string, purpose: string, json: string): Promise<string> {
  const encoder = new TextEncoder();
  const base = await crypto.subtle.importKey(
    "raw",
    Uint8Array.fromBase64(key.slice(7)),
    "HKDF",
    false,
    ["deriveKey"],
  );
  const hmac = await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new Uint8Array(32),
      info: encoder.encode(`ala:v1:seal:${purpose}`),
    },
    base,
    { name: "HMAC", hash: "SHA-256", length: 256 },
    false,
    ["sign"],
  );
  const payload = encoder.encode(json).toBase64({ alphabet: "base64url", omitPadding: true });
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", hmac, encoder.encode(payload)),
  ).toBase64({ alphabet: "base64url", omitPadding: true });
  return `${payload}.${signature}`;
}

async function rejection(promise: Promise<unknown>): Promise<SigningError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(SigningError);
    return error as SigningError;
  }
  throw new Error("expected a rejection");
}

describe("keys (AC-9)", () => {
  test("generateKey gives a fresh valid key", () => {
    const a = generateKey();
    expect(isKey(a)).toBe(true);
    expect(a).not.toBe(generateKey());
    expect(a).toMatch(/^base64:[A-Za-z0-9+/]{43}=$/);
  });

  test.each([
    ["31 bytes", keyOf(new Uint8Array(31))],
    ["33 bytes", keyOf(new Uint8Array(33))],
    ["no prefix", new Uint8Array(32).toBase64()],
    [
      "base64url text",
      `base64:${new Uint8Array(32).fill(251).toBase64({ alphabet: "base64url" })}`,
    ],
    ["a non canonical last character", keyA.replace(/E=$/, "F=")],
    ["a number", 42],
    ["undefined", undefined],
  ])("%s fails isKey", (_, value) => {
    expect(isKey(value)).toBe(false);
  });

  test("isKeyList splits, trims, and drops empty parts", () => {
    expect(isKeyList(` ${keyA} ,, ${keyB} `)).toBe(true);
    expect(isKeyList(`${keyA},short`)).toBe(false);
    expect(isKeyList(42)).toBe(false);
  });
});

describe("createSigner (AC-10)", () => {
  test("a bad current key rejects and names it, without key text", async () => {
    const error = await rejection(createSigner({ key: secret("base64:short") }));
    expect(error.code).toBe("invalid_key");
    expect(error.message).toBe(
      "Invalid signing key: the current key must be base64: followed by 32 bytes.",
    );
  });

  test("a key that is not a Secret rejects", async () => {
    const key = keyA as unknown as ReturnType<typeof secret<string>>;
    expect((await rejection(createSigner({ key }))).code).toBe("invalid_key");
  });

  test("a bad second previous key names previous key 2 and no part of any key", async () => {
    const bad = `${keyA.slice(0, -2)}`;
    const error = await rejection(signerOn(keyA, [keyB, bad]));
    expect(error.message).toBe(
      "Invalid signing key: previous key 2 must be base64: followed by 32 bytes.",
    );
    for (const key of [keyA, keyB, bad]) expect(error.message).not.toContain(key.slice(7, 17));
  });
});

describe("sign and verify (AC-11, AC-12)", () => {
  test("a 43 character signature verifies only for the same purpose and data", async () => {
    const signer = await signerOn(keyA);
    const signature = await signer.for("session").sign("hello");
    expect(signature).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await signer.for("session").verify("hello", signature)).toBe(true);
    expect(await signer.for("session").verify(new TextEncoder().encode("hello"), signature)).toBe(
      true,
    );
    expect(await signer.for("url").verify("hello", signature)).toBe(false);
    expect(await signer.for("session").verify("hellp", signature)).toBe(false);
    const flipped = (signature[0] === "A" ? "B" : "A") + signature.slice(1);
    expect(await signer.for("session").verify("hello", flipped)).toBe(false);
  });

  test("only the canonical spelling of a signature verifies", async () => {
    const signer = (await signerOn(keyA)).for("session");
    const signature = await signer.sign("data");
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const last = alphabet.indexOf(signature.at(-1)!);
    // The last character carries 4 data bits and 2 unused bits.
    const others = [0, 1, 2, 3]
      .map((bits) => alphabet[(last & ~3) | bits]!)
      .filter((char) => char !== signature.at(-1));
    expect(others).toHaveLength(3);
    for (const char of others) {
      expect(await signer.verify("data", signature.slice(0, -1) + char)).toBe(false);
    }
  });

  test("for returns one cached object per purpose and rejects a bad purpose", async () => {
    const signer = await signerOn(keyA);
    expect(signer.for("csrf")).toBe(signer.for("csrf"));
    for (const purpose of ["", "Session", "1abc", "a b", "a".repeat(65), "é"]) {
      expect(() => signer.for(purpose)).toThrow(SigningError);
    }
    expect(() => signer.for("a".repeat(64))).not.toThrow();
    try {
      signer.for("Bad");
    } catch (error) {
      expect((error as SigningError).code).toBe("invalid_purpose");
      expect((error as SigningError).message).toBe(
        "Invalid signing purpose: use lowercase letters, digits, and . _ : - with a letter first, at most 64 characters.",
      );
    }
  });

  test("another key gives another signature for the same purpose and data", async () => {
    const first = await (await signerOn(keyA)).for("session").sign("hello");
    expect(await (await signerOn(keyB)).for("session").sign("hello")).not.toBe(first);
    expect(await (await signerOn(keyB)).for("session").verify("hello", first)).toBe(false);
  });

  test("rotation: output of a previous key verifies, a removed key does not", async () => {
    const old = (await signerOn(keyA)).for("token");
    const rotated = (await signerOn(keyB, [keyA])).for("token");
    const onlyB = (await signerOn(keyB)).for("token");
    const signature = await old.sign("x");
    expect(await rotated.verify("x", signature)).toBe(true);
    expect(await onlyB.verify("x", signature)).toBe(false);
    // New output always uses the current key.
    expect(await rotated.sign("x")).toBe(await onlyB.sign("x"));
  });
});

describe("seal and open (AC-12, AC-13)", () => {
  test("round trips JSON and does not open under another purpose", async () => {
    const signer = await signerOn(keyA);
    const value: JsonValue = { id: 7, tags: ["a"], ok: true, none: null };
    const sealed = await signer.for("session").seal(value);
    expect(sealed).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/);
    expect(await signer.for("session").open(sealed)).toEqual({ ok: true, value });
    expect(await signer.for("url").open(sealed)).toEqual({ ok: false, reason: "invalid" });
  });

  test("expiry follows the injected clock", async () => {
    let now = 1_000_000_000_000;
    const signer = (await signerOn(keyA, [], () => now)).for("url");
    const sealed = await signer.seal("x", { expiresIn: 60 });
    now += 59_000;
    expect(await signer.open(sealed)).toEqual({ ok: true, value: "x" });
    now += 1_000;
    expect(await signer.open(sealed)).toEqual({ ok: false, reason: "expired" });
  });

  test("a sign output over the same payload text never opens", async () => {
    const signer = (await signerOn(keyA)).for("session");
    const sealed = await signer.seal("x");
    const payload = sealed.slice(0, sealed.lastIndexOf("."));
    const forged = `${payload}.${await signer.sign(payload)}`;
    expect(await signer.open(forged)).toEqual({ ok: false, reason: "invalid" });
  });

  test("a value sealed with a previous key opens, and fails once the key is removed", async () => {
    const sealed = await (await signerOn(keyA)).for("session").seal(1);
    expect(await (await signerOn(keyB, [keyA])).for("session").open(sealed)).toEqual({
      ok: true,
      value: 1,
    });
    expect((await (await signerOn(keyB)).for("session").open(sealed)).ok).toBe(false);
  });

  test.each([0, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
    "expiresIn %p rejects with invalid_expiry",
    async (expiresIn) => {
      const signer = (await signerOn(keyA)).for("url");
      const error = await rejection(signer.seal("x", { expiresIn }));
      expect(error.code).toBe("invalid_expiry");
      expect(error.message).toBe(
        "Invalid expiry: expiresIn must be a positive whole number of seconds.",
      );
    },
  );

  test("an expiry past the safe integer range, or a clock that is not a number, rejects with invalid_expiry", async () => {
    const huge = (await signerOn(keyA)).for("url");
    const big = await rejection(huge.seal("x", { expiresIn: Number.MAX_SAFE_INTEGER }));
    expect((big as SigningError).code).toBe("invalid_expiry");
    const broken = (await signerOn(keyA, [], () => Number.NaN)).for("url");
    const nan = await rejection(broken.seal("x", { expiresIn: 60 }));
    expect((nan as SigningError).code).toBe("invalid_expiry");
    // Without an expiry the clock is not read, so sealing still works.
    expect((await broken.open(await broken.seal("x"))).ok).toBe(true);
  });

  test("values JSON cannot hold reject with invalid_value", async () => {
    const signer = (await signerOn(keyA)).for("url");
    const cycle: Record<string, unknown> = {};
    cycle["self"] = cycle;
    for (const value of [undefined, () => 1, Symbol("s"), 1n, cycle]) {
      const error = await rejection(signer.seal(value as JsonValue));
      expect(error.code).toBe("invalid_value");
      expect(error.message).toBe("Invalid value: only JSON values can be sealed.");
    }
  });
});

describe("hostile input (AC-15)", () => {
  test("verify and open never throw", async () => {
    const signer = (await signerOn(keyA)).for("session");
    const inputs: unknown[] = [
      undefined,
      null,
      42,
      "",
      "nodot",
      "a.b.c.d",
      `x.${"A".repeat(42)}`,
      `x.${"A".repeat(44)}`,
      `x.${"é".repeat(43)}`,
      {},
    ];
    for (const input of inputs) {
      expect(await signer.verify("data", input)).toBe(false);
      expect(await signer.open(input)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(await signer.verify(undefined as unknown as string, "A".repeat(43))).toBe(false);
  });

  test("an authentic payload that is broken JSON, an array, or has no v is invalid", async () => {
    const signer = (await signerOn(keyA)).for("session");
    for (const json of ["{broken", "[1]", '{"w":1}', '{"v":1,"e":1.5}', "null", "\u00ff"]) {
      expect(await signer.open(await sealedBy(keyA, "session", json))).toEqual({
        ok: false,
        reason: "invalid",
      });
    }
    // The helper itself is right: a good payload opens.
    expect(await signer.open(await sealedBy(keyA, "session", '{"v":2}'))).toEqual({
      ok: true,
      value: 2,
    });
  });
});

describe("derived secrets (AC-14)", () => {
  test("stable per key and purpose, different across purposes, never the key", async () => {
    const signer = await signerOn(keyA, [keyB]);
    const first = (await signer.for("csrf").secret()).reveal();
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect((await signer.for("csrf").secret()).reveal()).toBe(first);
    expect((await (await signerOn(keyA)).for("csrf").secret()).reveal()).toBe(first);
    expect((await signer.for("session").secret()).reveal()).not.toBe(first);
    expect(first).not.toBe(keyA.slice(7));
    const previous = await signer.for("csrf").previousSecrets();
    expect(previous.map((s) => s.reveal())).toEqual([
      (await (await signerOn(keyB)).for("csrf").secret()).reveal(),
    ]);
  });
});

describe("derived secrets with several previous keys (AC-14)", () => {
  test("previousSecrets follows the order of previousKeys", async () => {
    const keyC = keyOf(new Uint8Array(32).fill(3));
    const signer = await signerOn(keyA, [keyB, keyC]);
    const previous = await signer.for("csrf").previousSecrets();
    const expected = [
      (await (await signerOn(keyB)).for("csrf").secret()).reveal(),
      (await (await signerOn(keyC)).for("csrf").secret()).reveal(),
    ];
    expect(previous.map((s) => s.reveal())).toEqual(expected);
    expect(expected[0]).not.toBe(expected[1]);
  });
});

describe("test signer (AC-16)", () => {
  test("testSigner output opens on a signer created from testKey", async () => {
    const sealed = await (await testSigner()).for("session").seal({ a: 1 });
    const real = await createSigner({ key: secret(testKey) });
    expect(await real.for("session").open(sealed)).toEqual({ ok: true, value: { a: 1 } });
  });

  test("testKey is a valid key and testSigner round trips with a clock", async () => {
    expect(isKey(testKey)).toBe(true);
    expect(new TextDecoder().decode(Uint8Array.fromBase64(testKey.slice(7)))).toBe(
      "ala-test-key-not-for-production!",
    );
    let now = 0;
    const signer = (await testSigner({ now: () => now })).for("session");
    const sealed = await signer.seal({ a: 1 }, { expiresIn: 1 });
    expect((await signer.open(sealed)).ok).toBe(true);
    now = 1_000;
    expect(await signer.open(sealed)).toEqual({ ok: false, reason: "expired" });
    expect(await (await testSigner()).for("session").open(sealed)).toEqual({
      ok: false,
      reason: "expired",
    });
  });
});
