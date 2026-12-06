// serve without a spawned process (spec 0004, AC-12 and AC-13). The signal
// paths that exit the process are covered by tests/shutdown.test.ts.

import { describe, expect, test } from "bun:test";
import type { HttpEngine, Route } from "../http/index.ts";
import { createApp } from "./app.ts";
import { defineModule } from "./module.ts";
import { serve } from "./serve.ts";
import { createLogger } from "../logging/index.ts";
import { fakeLogSink } from "../testing/index.ts";
import { spyOn } from "bun:test";

const hello: Route = { method: "GET", path: "/", handler: () => "hello" };

function appWith(log: string[], fail = false) {
  return createApp({
    modules: [
      defineModule({
        name: "m",
        setup: () => ({
          routes: [hello],
          stop() {
            log.push("app");
            if (fail) throw new Error("app stop failed");
          },
        }),
      }),
    ],
  });
}

const listeners = () => process.listenerCount("SIGINT") + process.listenerCount("SIGTERM");

describe("serve", () => {
  test("serves the app on the native engine and stops the server, then the app", async () => {
    const log: string[] = [];
    const running = await serve(appWith(log), { port: 0, hostname: "127.0.0.1", signals: false });
    expect(running.url.hostname).toBe("127.0.0.1");
    const response = await fetch(running.url);
    expect(await response.json()).toBe("hello");
    const first = running.stop();
    expect(running.stop()).toBe(first);
    await first;
    expect(log).toEqual(["app"]);
    expect(fetch(running.url)).rejects.toThrow();
  });

  test("signals: false registers no listener", async () => {
    const before = listeners();
    const running = await serve(appWith([]), { port: 0, hostname: "127.0.0.1", signals: false });
    expect(listeners()).toBe(before);
    await running.stop();
  });

  test("by default it registers one listener per signal, and stop removes them", async () => {
    const before = listeners();
    const running = await serve(appWith([]), { port: 0, hostname: "127.0.0.1" });
    expect(listeners()).toBe(before + 2);
    await running.stop();
    expect(listeners()).toBe(before);
  });

  test("a failed step rejects with one AggregateError holding every failure, after both ran", async () => {
    const log: string[] = [];
    const engine: HttpEngine = {
      name: "failing",
      serve: async () => ({
        url: new URL("http://127.0.0.1:1/"),
        stop: async () => {
          log.push("engine");
          throw new Error("engine stop failed");
        },
      }),
    };
    const running = await serve(appWith(log, true), { port: 0, engine, signals: false });
    const error = await running.stop().catch((caught: unknown) => caught);
    expect(log).toEqual(["engine", "app"]);
    expect(error).toBeInstanceOf(AggregateError);
    expect((error as AggregateError).errors.map((e: Error) => e.message)).toEqual([
      "engine stop failed",
      "app stop failed",
    ]);
  });

  test("an engine that fails to start rejects and leaves no listener", async () => {
    const before = listeners();
    const engine: HttpEngine = {
      name: "broken",
      serve: () => Promise.reject(new Error("port taken")),
    };
    expect(serve(appWith([]), { port: 0, engine })).rejects.toThrow("port taken");
    expect(listeners()).toBe(before);
  });
});

// Spec 0007, AC-14: serve passes its logger to the default engine it creates.
test("serve hands its logger to the default engine", async () => {
  const logged = spyOn(console, "error").mockImplementation(() => {});
  const sink = fakeLogSink();
  const failing = {
    fetch: (): Response => {
      throw new Error("engine level failure");
    },
    stop: () => Promise.resolve(),
  };
  const running = await serve(failing, {
    port: 0,
    hostname: "127.0.0.1",
    signals: false,
    logger: createLogger({ sinks: [sink] }),
  });
  try {
    const response = await fetch(running.url);
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Internal Server Error");
    expect(sink.records.map((record) => record.message)).toEqual(["app.fetch failed."]);
    expect(logged).not.toHaveBeenCalled();
  } finally {
    logged.mockRestore();
    await running.stop();
  }
});

// Spec 0008, AC-10: without a logger option, serve uses app.logger for the default engine.
test("serve defaults to app.logger", async () => {
  const logged = spyOn(console, "error").mockImplementation(() => {});
  const sink = fakeLogSink();
  const failing = {
    fetch: (): Response => {
      throw new Error("engine level failure");
    },
    stop: () => Promise.resolve(),
    logger: createLogger({ sinks: [sink] }),
  };
  const running = await serve(failing, { port: 0, hostname: "127.0.0.1", signals: false });
  try {
    expect((await fetch(running.url)).status).toBe(500);
    expect(sink.records.map((record) => record.message)).toEqual(["app.fetch failed."]);
    expect(logged).not.toHaveBeenCalled();
  } finally {
    logged.mockRestore();
    await running.stop();
  }
});

// Spec 0008, AC-11: a bad stopTimeout throws before serve listens.
describe("stopTimeout validation (AC-11)", () => {
  const MESSAGE =
    "stopTimeout must be false or a positive number of milliseconds, at most 2147483647.";

  test.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, 2_147_483_648, true, "10"])(
    "%p throws before any engine starts",
    async (stopTimeout) => {
      let started = false;
      const engine: HttpEngine = {
        name: "never",
        serve: async () => {
          started = true;
          return { url: new URL("http://127.0.0.1:1/"), stop: async () => {} };
        },
      };
      const call = serve(appWith([]), {
        port: 0,
        engine,
        signals: false,
        stopTimeout: stopTimeout as number,
      });
      expect(call).rejects.toThrow(MESSAGE);
      await call.catch(() => {});
      expect(started).toBe(false);
    },
  );

  test.each([false, 1, 2_147_483_647, 0.5])("%p is accepted", async (stopTimeout) => {
    const running = await serve(appWith([]), {
      port: 0,
      hostname: "127.0.0.1",
      signals: false,
      stopTimeout,
    });
    await running.stop();
  });
});

// Spec 0008, AC-10: running.stop() called by code rejects but records nothing itself.
test("running.stop() from code records nothing, even with a logger", async () => {
  const sink = fakeLogSink();
  const running = await serve(appWith([], true), {
    port: 0,
    hostname: "127.0.0.1",
    signals: false,
    logger: createLogger({ sinks: [sink] }),
  });
  expect(running.stop()).rejects.toThrow("1 stop step(s) failed.");
  await running.stop().catch(() => {});
  expect(sink.records).toEqual([]);
});
