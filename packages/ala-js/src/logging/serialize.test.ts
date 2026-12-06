// The value walk and redaction (spec 0007, AC-5 to AC-8), seen through records.

import { describe, expect, test } from "bun:test";
import { secret } from "../config/index.ts";
import { fakeLogSink } from "../testing/index.ts";
import { DEFAULT_REDACT_KEYS, createLogger, type LoggerOptions } from "./index.ts";

/** The fields of the one record a call writes. */
function fieldsOf(fields: Record<string, unknown>, options: LoggerOptions = {}) {
  const fake = fakeLogSink();
  createLogger({ ...options, sinks: [fake] }).info("x", fields);
  return fake.records[0]!.fields as Record<string, unknown>;
}

/** Nests `leaf` inside `levels` objects: `{ n: { n: ... leaf } }`. */
function nest(levels: number, leaf: unknown): unknown {
  let value = leaf;
  for (let index = 0; index < levels; index++) value = { n: value };
  return value;
}

describe("safe values (AC-6)", () => {
  test("toJSON, bigint, Map, Set, dropped values, and non finite numbers", () => {
    const fields = fieldsOf({
      config: { key: secret("hunter2-value"), port: 3000 },
      at: new Date(0),
      big: 12345678901234567890n,
      map: new Map<unknown, unknown>([
        [1, "one"],
        ["two", undefined],
      ]),
      set: new Set([1, undefined, () => 1]),
      gone: undefined,
      fn: () => 1,
      sym: Symbol("s"),
      list: [undefined, Number.NaN, Number.POSITIVE_INFINITY, -0],
    });
    expect(fields).toEqual({
      config: { key: "[redacted]", port: 3000 },
      at: "1970-01-01T00:00:00.000Z",
      big: "12345678901234567890",
      map: { "1": "one" },
      set: [1, null, null],
      list: [null, null, null, -0],
    });
    expect(JSON.stringify(fields)).not.toContain("hunter2");
  });

  test("toJSON is called once; its result is walked without calling it again", () => {
    let calls = 0;
    const self = {
      label: "self",
      toJSON() {
        calls++;
        return this;
      },
    };
    expect(fieldsOf({ self })).toEqual({ self: { label: "self" } });
    expect(calls).toBe(1);
  });

  test("a cycle becomes [circular], and a shared object that is not a cycle is kept", () => {
    const loop: Record<string, unknown> = { name: "loop" };
    loop.self = loop;
    const shared = { ok: true };
    expect(fieldsOf({ loop, pair: [shared, shared] })).toEqual({
      loop: { name: "loop", self: "[circular]" },
      pair: [{ ok: true }, { ok: true }],
    });
  });

  test("a value at depth 9 becomes [truncated]; depth 8 is kept", () => {
    expect(fieldsOf({ deep: nest(7, "leaf") })).toEqual({ deep: nest(7, "leaf") });
    expect(fieldsOf({ deep: nest(8, "leaf") })).toEqual({ deep: nest(8, "[truncated]") });
  });

  test("throwing getters, toJSON, and Proxy traps give [unreadable] and the walk goes on", () => {
    const hostileKeys = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error("ownKeys");
        },
      },
    );
    const fields = fieldsOf({
      getter: {
        get bad() {
          throw new Error("getter");
        },
        good: 1,
      },
      badToJSON: {
        toJSON() {
          throw new Error("toJSON");
        },
      },
      hostileKeys,
      after: "still here",
    });
    expect(fields).toEqual({
      getter: { bad: "[unreadable]", good: 1 },
      badToJSON: "[unreadable]",
      hostileKeys: "[unreadable]",
      after: "still here",
    });
  });

  test("a __proto__ key is plain data and the caller's objects are never changed", () => {
    const input = JSON.parse('{"__proto__":{"polluted":true},"a":[1]}') as Record<string, unknown>;
    const before = JSON.stringify(input);
    const fields = fieldsOf({ input });
    const walked = fields.input as Record<string, unknown>;
    expect(Object.getPrototypeOf(walked)).toBeNull();
    expect(Object.keys(walked)).toEqual(["__proto__", "a"]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(JSON.stringify(input)).toBe(before);
    expect(Object.isFrozen(input)).toBe(false);
    expect(Object.isFrozen(walked.a)).toBe(true);
  });

  test("a context function that returns undefined or a non plain object adds nothing", () => {
    expect(fieldsOf({ a: 1 }, { context: () => undefined })).toEqual({ a: 1 });
    expect(fieldsOf({ a: 1 }, { context: () => new Map([["b", 2]]) as never })).toEqual({ a: 1 });
  });
});

describe("errors (AC-7)", () => {
  test("name, message, stack, own properties, then cause", () => {
    const inner = new TypeError("inner");
    const error = Object.assign(new Error("outer", { cause: inner }), { code: "E_BUSY" });
    const walked = fieldsOf({ error }).error as Record<string, unknown>;
    expect(Object.keys(walked)).toEqual(["name", "message", "stack", "code", "cause"]);
    expect(walked).toMatchObject({ name: "Error", message: "outer", code: "E_BUSY" });
    expect(walked.stack).toBe(error.stack!);
    expect(walked.cause).toMatchObject({
      name: "TypeError",
      message: "inner",
      stack: inner.stack!,
    });
  });

  test("an AggregateError carries errors last", () => {
    const error = new AggregateError([new Error("a"), "b"], "many");
    const walked = fieldsOf({ error }).error as Record<string, unknown>;
    expect(Object.keys(walked)).toEqual(["name", "message", "stack", "errors"]);
    expect((walked.errors as unknown[])[1]).toBe("b");
    expect((walked.errors as Record<string, unknown>[])[0]!.message).toBe("a");
  });
});

describe("redaction (AC-8)", () => {
  test("the default list matches by suffix at any depth, in errors, maps, and bindings", () => {
    const fake = fakeLogSink();
    const log = createLogger({ sinks: [fake] }).child({ apiKey: "k1" });
    const error = Object.assign(new Error("x"), { password: "p" });
    log.info("x", {
      currentPassword: "p1",
      access_token: "t1",
      refreshTokens: ["t2"],
      "Set-Cookie": "c1",
      client_secret: "s1",
      nested: { deeper: { authorization: "Bearer t3" } },
      headers: new Map([["cookie", "c2"]]),
      error,
      tokenCount: 3,
      user: "Sam",
    });
    const { fields } = fake.records[0]!;
    const text = JSON.stringify(fields);
    for (const leaked of ["k1", "p1", "t1", "t2", "c1", "s1", "t3", "c2", '"p"']) {
      expect(text).not.toContain(leaked);
    }
    expect(fields).toMatchObject({
      apiKey: "[redacted]",
      refreshTokens: "[redacted]",
      tokenCount: 3,
      user: "Sam",
      nested: { deeper: { authorization: "[redacted]" } },
      headers: { cookie: "[redacted]" },
      error: { password: "[redacted]" },
    });
  });

  test("a redacted value is never read", () => {
    let reads = 0;
    fieldsOf({
      get password() {
        reads++;
        return "p";
      },
    });
    expect(reads).toBe(0);
  });

  test("a custom list replaces the default, and an empty list turns redaction off", () => {
    expect(fieldsOf({ pin: 1, password: "p" }, { redact: ["PIN"] })).toEqual({
      pin: "[redacted]",
      password: "p",
    });
    expect(fieldsOf({ password: "p" }, { redact: [] })).toEqual({ password: "p" });
  });

  test("a bad entry throws the exact TypeError", () => {
    for (const entry of ["", "_", "-_-", 5]) {
      expect(() => createLogger({ sinks: [], redact: [entry as never] })).toThrow(
        new TypeError("redact entries must be strings with at least one letter or digit."),
      );
    }
  });

  test("the default list is frozen and the message text is never scanned", () => {
    expect(Object.isFrozen(DEFAULT_REDACT_KEYS)).toBe(true);
    const fake = fakeLogSink();
    createLogger({ sinks: [fake] }).info("password=hunter2");
    expect(fake.records[0]!.message).toBe("password=hunter2");
  });
});

// Gaps found by /test: depth is counted the same way for context, bindings, and causes.
describe("depth everywhere (AC-6, AC-7)", () => {
  test("a context result and bindings truncate at depth 9 like call fields", () => {
    const fake = fakeLogSink();
    createLogger({ sinks: [fake], context: () => ({ ctx: nest(8, "leaf") }) })
      .child({ bound: nest(8, "leaf") })
      .info("x");
    expect(fake.records[0]!.fields as Record<string, unknown>).toEqual({
      ctx: nest(8, "[truncated]"),
      bound: nest(8, "[truncated]"),
    });
  });

  test("a long cause chain is counted against the depth limit", () => {
    let error = new Error("e0");
    for (let index = 1; index <= 10; index++) error = new Error(`e${index}`, { cause: error });
    let walked = fieldsOf({ error }).error as Record<string, unknown>;
    let levels = 1;
    while (typeof walked.cause === "object") {
      walked = walked.cause as Record<string, unknown>;
      levels++;
    }
    expect(walked.cause).toBe("[truncated]");
    expect(levels).toBe(8);
  });

  test("an error inside an array or a map is walked like a top level error", () => {
    const fields = fieldsOf({
      list: [new Error("in list")],
      map: new Map([["e", new RangeError("in map")]]),
    });
    expect((fields.list as Record<string, unknown>[])[0]).toMatchObject({ message: "in list" });
    expect((fields.map as Record<string, Record<string, unknown>>).e).toMatchObject({
      name: "RangeError",
      message: "in map",
    });
  });

  test("an invalid Date is walked as null, as JSON.stringify does", () => {
    expect(fieldsOf({ at: new Date(Number.NaN) })).toEqual({ at: null });
  });
});

// Review finding (2026-12-06): a Map key that cannot become text.
test("a Map whose key cannot be turned into text becomes [unreadable] and the walk goes on", () => {
  const badKey = Object.create(null) as object;
  expect(fieldsOf({ map: new Map([[badKey, 1]]), after: 2 })).toEqual({
    map: "[unreadable]",
    after: 2,
  });
});
