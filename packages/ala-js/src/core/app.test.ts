// createApp at run time (spec 0004, AC-9 and the stop hooks of AC-12).

import { describe, expect, test } from "bun:test";
import type { Route } from "../http/index.ts";
import { createApp } from "./app.ts";
import { defineModule, type Module } from "./module.ts";

const ping = (path: string, body: unknown = "pong"): Route => ({
  method: "GET",
  path,
  handler: () => body,
});

const plain = (name: string, routes: Route[] = []) =>
  defineModule({ name, setup: () => ({ routes }) });

const fetchJson = async (
  app: { fetch(r: Request): Response | Promise<Response> },
  path: string,
) => {
  const response = await app.fetch(new Request(`http://ala.test${path}`));
  return { status: response.status, body: (await response.text()) || undefined };
};

describe("createApp (AC-9)", () => {
  test("calls each setup exactly once, in list order, and serves every module's routes", async () => {
    const calls: string[] = [];
    const tracked = (name: string, path: string) =>
      defineModule({
        name,
        setup() {
          calls.push(name);
          return { routes: [ping(path, name)] };
        },
      });
    const app = createApp({ modules: [tracked("a", "/a"), tracked("b", "/b")] });
    expect(calls).toEqual(["a", "b"]);
    expect(await fetchJson(app, "/a")).toEqual({ status: 200, body: '"a"' });
    expect(await fetchJson(app, "/b")).toEqual({ status: 200, body: '"b"' });
  });

  test("two apps from the same modules share no state", async () => {
    const counter = defineModule({
      name: "counter",
      setup({ start }: { start: number }) {
        let count = start;
        return { routes: [{ method: "POST", path: "/n", handler: () => ++count } satisfies Route] };
      },
    });
    const first = createApp({ modules: [counter], provide: { start: 0 } });
    const second = createApp({ modules: [counter], provide: { start: 0 } });
    await first.fetch(new Request("http://ala.test/n", { method: "POST" }));
    const response = await second.fetch(new Request("http://ala.test/n", { method: "POST" }));
    expect(await response.json()).toBe(1);
  });

  test("throws on a repeated module name before any setup runs", () => {
    let ran = false;
    const marker = defineModule({ name: "x", setup: () => ((ran = true), {}) });
    expect(() => createApp({ modules: [marker, plain("x")] })).toThrow(
      'Two modules are named "x".',
    );
    expect(ran).toBe(false);
  });

  test("throws on a duplicate route across modules", () => {
    expect(() =>
      createApp({ modules: [plain("a", [ping("/x")]), plain("b", [ping("/x")])] }),
    ).toThrow("Two routes are declared for GET /x.");
  });

  test("throws on a bad pattern and on a status the kernel cannot send", () => {
    expect(() => createApp({ modules: [plain("a", [ping("x")])] })).toThrow("is not valid");
    const bad: Route = { method: "POST", path: "/x", status: 204, handler: () => null };
    expect(() => createApp({ modules: [plain("a", [bad])] })).toThrow("cannot send");
  });

  test("throws when setup returns a promise", () => {
    const asyncModule = { name: "slow", setup: async () => ({}) } as unknown as Module;
    expect(() => createApp({ modules: [asyncModule] })).toThrow(
      'Module "slow" returned a promise from setup. Setup must be synchronous.',
    );
  });
});

describe("the guard view (AC-10)", () => {
  test("a missing key throws while setup runs, even with a destructuring default", () => {
    const withDefault = {
      name: "employee",
      setup: ({ employees = 1 }: { employees?: number }) => (void employees, {}),
    } as unknown as Module;
    expect(() => createApp({ modules: [withDefault] })).toThrow(
      'Module "employee" needs "employees", but createApp was given no such key in provide.',
    );
  });

  test("symbol keys, then, and toJSON never throw, and the view is frozen", () => {
    let seen: unknown[] = [];
    const probe = {
      name: "probe",
      setup(needs: Record<PropertyKey, unknown>) {
        seen = [needs[Symbol.iterator], needs.then, needs.toJSON, Object.isFrozen(needs)];
        return {};
      },
    } as unknown as Module;
    createApp({ modules: [probe], provide: { a: 1 } });
    expect(seen).toEqual([undefined, undefined, undefined, true]);
  });

  test("after setup returns, a missing key reads as undefined", () => {
    let kept: Record<string, unknown> = {};
    const keeper = {
      name: "keeper",
      setup(needs: Record<string, unknown>) {
        kept = needs;
        return {};
      },
    } as unknown as Module;
    createApp({ modules: [keeper], provide: { a: 1 } });
    expect(kept.a).toBe(1);
    expect(kept.missing).toBeUndefined();
  });

  test("setup gets a copy: changing provide later changes nothing", () => {
    const provide: Record<string, unknown> = { value: "first" };
    let read: unknown;
    const reader = defineModule({
      name: "reader",
      setup(needs: { value: string }) {
        read = needs.value;
        return {};
      },
    });
    createApp({ modules: [reader], provide: provide as { value: string } });
    provide.value = "second";
    expect(read).toBe("first");
  });
});

const stopping = (name: string, log: string[], fail = false) =>
  defineModule({
    name,
    setup: () => ({
      async stop() {
        log.push(name);
        if (fail) throw new Error(`${name} failed`);
      },
    }),
  });

describe("app.stop (AC-12)", () => {
  test("runs stop hooks in reverse module order, and twice returns the first promise", async () => {
    const log: string[] = [];
    const app = createApp({ modules: [stopping("a", log), plain("none"), stopping("b", log)] });
    const first = app.stop();
    expect(app.stop()).toBe(first);
    await first;
    expect(log).toEqual(["b", "a"]);
  });

  test("a failing hook does not skip the rest, and stop rejects with an AggregateError", async () => {
    const log: string[] = [];
    const app = createApp({
      modules: [stopping("a", log, true), stopping("b", log), stopping("c", log, true)],
    });
    const error = await app.stop().catch((caught: unknown) => caught);
    expect(log).toEqual(["c", "b", "a"]);
    expect(error).toBeInstanceOf(AggregateError);
    expect((error as AggregateError).errors.map((e: Error) => e.message)).toEqual([
      "c failed",
      "a failed",
    ]);
  });
});

// Spec 0008: createApp exposes its logger option and names the stop step now running.
describe("createApp logger and stopStep (spec 0008)", () => {
  test("app.logger is the option, and ownsLogger is not set", () => {
    const logger = { name: "stand in" } as unknown as NonNullable<
      Parameters<typeof createApp>[0]["logger"]
    >;
    const app = createApp({ modules: [], logger });
    expect(app.logger).toBe(logger);
    expect(app.ownsLogger).toBeUndefined();
    expect(createApp({ modules: [] }).logger).toBeUndefined();
  });

  test("stopStep names each module hook, then scopes, then clears", async () => {
    const steps: (string | undefined)[] = [];
    let app: ReturnType<typeof createApp> | undefined;
    const probe = () => void steps.push(app?.stopStep);
    app = createApp({
      modules: [
        defineModule({ name: "a", setup: () => ({ stop: probe }) }),
        defineModule({ name: "b", setup: () => ({ stop: probe }) }),
      ],
      scopes: {
        scope: () => {
          throw new Error("unused");
        },
        stop: async () => probe(),
      },
    });
    expect(app.stopStep).toBeUndefined();
    await app.stop();
    expect(steps).toEqual(['module "b"', 'module "a"', "scopes"]);
    expect(app.stopStep).toBeUndefined();
  });
});
