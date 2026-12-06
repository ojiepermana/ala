// The guard view (spec 0008, moved out of app.ts): the record a provider or a module
// reads its needs through. bootApp's use of it is covered in boot.test.ts (AC-3);
// these tests pin the view on its own.

import { describe, expect, test } from "bun:test";
import { guardView } from "./guard.ts";

const message = (key: string) => `missing "${key}"`;

describe("guardView", () => {
  test("reads a key that exists, including one whose value is undefined", () => {
    const { view } = guardView({ db: 1, empty: undefined }, message);
    expect(view.db).toBe(1);
    expect(view.empty).toBeUndefined();
  });

  test("reading a missing string key throws the message for that key", () => {
    const { view } = guardView({ db: 1 } as Record<string, unknown>, message);
    expect(() => view.cache).toThrow('missing "cache"');
  });

  test("then and toJSON are not guarded, so the view can be awaited and serialized", async () => {
    const { view } = guardView({ db: 1 }, message);
    expect(await Promise.resolve(view)).toBe(view);
    expect(JSON.stringify(view)).toBe('{"db":1}');
  });

  test("a symbol key is not guarded", () => {
    const { view } = guardView({ db: 1 }, message);
    expect((view as Record<symbol, unknown>)[Symbol("x")]).toBeUndefined();
  });

  test("after release, a missing key reads as undefined", () => {
    const guard = guardView({ db: 1 } as Record<string, unknown>, message);
    guard.release();
    expect(guard.view.cache).toBeUndefined();
    expect(guard.view.db).toBe(1);
  });

  test("threw is true only for an error the guard itself threw", () => {
    const guard = guardView({} as Record<string, unknown>, message);
    let caught: unknown;
    try {
      void guard.view.db;
    } catch (error) {
      caught = error;
    }
    expect(guard.threw(caught)).toBe(true);
    expect(guard.threw(new Error('missing "db"'))).toBe(false);
    expect(guard.threw("missing")).toBe(false);
    expect(guard.threw(null)).toBe(false);
  });

  test("a second guard does not claim the first guard's errors", () => {
    const first = guardView({} as Record<string, unknown>, message);
    const second = guardView({} as Record<string, unknown>, message);
    let caught: unknown;
    try {
      void first.view.db;
    } catch (error) {
      caught = error;
    }
    expect(second.threw(caught)).toBe(false);
  });

  test("the view is a frozen copy: writes fail and later changes to the record do not show", () => {
    const record: Record<string, unknown> = { db: 1 };
    const { view } = guardView(record, message);
    expect(Object.isFrozen(view)).toBe(true);
    expect(() => {
      (view as Record<string, unknown>).db = 2;
    }).toThrow();
    record.cache = 3;
    expect(() => view.cache).toThrow('missing "cache"');
  });
});
