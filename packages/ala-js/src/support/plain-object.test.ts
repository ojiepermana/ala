// isPlainObject (spec 0008): bootApp and createApp use it to reject a setup result
// or a provide that is not a plain record (AC-5).

import { describe, expect, test } from "bun:test";
import { isPlainObject } from "./plain-object.ts";

describe("isPlainObject", () => {
  test("accepts an object literal, an empty one, and one made by Object.create(null)", () => {
    expect(isPlainObject({ a: 1 })).toBe(true);
    expect(isPlainObject({})).toBe(true);
    expect(isPlainObject(Object.create(null))).toBe(true);
  });

  test("accepts a frozen literal", () => {
    expect(isPlainObject(Object.freeze({ a: 1 }))).toBe(true);
  });

  test.each([undefined, null, 0, 1, "x", true, Symbol("s"), 10n])(
    "rejects the primitive %p",
    (value) => {
      expect(isPlainObject(value)).toBe(false);
    },
  );

  test.each([
    ["an array", []],
    ["a function", () => ({})],
    ["a Date", new Date()],
    ["a Map", new Map()],
    [
      "a class instance",
      new (class Box {
        readonly size = 1;
      })(),
    ],
    ["a Promise", Promise.resolve({})],
    ["an object whose prototype is another object", Object.create({ inherited: 1 })],
  ])("rejects %s", (_label, value) => {
    expect(isPlainObject(value)).toBe(false);
  });
});
