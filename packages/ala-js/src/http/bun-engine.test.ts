// Native engine details the shared suite does not pin (spec 0003, rules E4, E6 to E8).
// The contract behavior itself is covered by tests/conformance/bun-engine.test.ts.

import { describe, expect, spyOn, test } from "bun:test";
import * as http from "./index.ts";
import { bunEngine, type HttpApp } from "./index.ts";

const hello: HttpApp = { fetch: () => new Response("hello") };

describe("ala-js/http public surface", () => {
  test("exports bunEngine as its only runtime value (AC-1)", () => {
    expect(Object.keys(http)).toEqual(["bunEngine"]);
  });

  test("the native engine is named bun", () => {
    expect(bunEngine().name).toBe("bun");
  });
});

describe("bunEngine", () => {
  test("each serve call is an independent server (E8)", async () => {
    const engine = bunEngine();
    const first = await engine.serve(
      { fetch: () => new Response("first") },
      { port: 0, hostname: "127.0.0.1" },
    );
    const second = await engine.serve(
      { fetch: () => new Response("second") },
      { port: 0, hostname: "127.0.0.1" },
    );
    try {
      expect(first.url.port).not.toBe(second.url.port);
      await first.stop();
      expect(await (await fetch(second.url)).text()).toBe("second");
    } finally {
      await first.stop();
      await second.stop();
    }
  });

  test("leaving hostname out gives a localhost url (value sourcing, E6)", async () => {
    const running = await bunEngine().serve(hello, { port: 0 });
    try {
      expect(running.url.hostname).toBe("localhost");
      expect(running.url.port).not.toBe("0");
    } finally {
      await running.stop();
    }
  });

  test("hostname undefined behaves like hostname left out (exactOptionalPropertyTypes)", async () => {
    const running = await bunEngine().serve(hello, { port: 0, hostname: undefined });
    try {
      expect(running.url.hostname).toBe("localhost");
    } finally {
      await running.stop();
    }
  });

  test("a non integer port, NaN, or Infinity rejects with RangeError before binding (E7, AC-4)", async () => {
    for (const port of [Number.NaN, Number.POSITIVE_INFINITY, 80.5, 65536, -1]) {
      await expect(bunEngine().serve(hello, { port })).rejects.toBeInstanceOf(RangeError);
    }
  });

  test("stop called twice returns the same promise (E5)", async () => {
    const running = await bunEngine().serve(hello, { port: 0, hostname: "127.0.0.1" });
    const once = running.stop();
    expect(running.stop()).toBe(once);
    await once;
  });

  test("a value that is not a Response is logged with its kind, not its content (E4)", async () => {
    const logged = spyOn(console, "error").mockImplementation(() => {});
    const app: HttpApp = {
      fetch: (request) =>
        (new URL(request.url).pathname === "/null"
          ? null
          : { token: "secret" }) as unknown as Response,
    };
    const running = await bunEngine().serve(app, { port: 0, hostname: "127.0.0.1" });
    try {
      for (const path of ["/null", "/object"]) {
        const response = await fetch(new URL(path, running.url));
        expect(response.status).toBe(500);
        expect(await response.text()).toBe("Internal Server Error");
      }
      const messages = logged.mock.calls.map(([error]) => String(error));
      expect(messages).toEqual([
        "TypeError: app.fetch resolved to null, which is not a Response.",
        "TypeError: app.fetch resolved to Object, which is not a Response.",
      ]);
    } finally {
      logged.mockRestore();
      await running.stop();
    }
  });

  test("a thrown non Error value still gives the bare 500 (E4)", async () => {
    const logged = spyOn(console, "error").mockImplementation(() => {});
    const app: HttpApp = {
      fetch: () => {
        throw "a plain string with private text";
      },
    };
    const running = await bunEngine().serve(app, { port: 0, hostname: "127.0.0.1" });
    try {
      const response = await fetch(running.url);
      expect(response.status).toBe(500);
      expect(await response.text()).toBe("Internal Server Error");
      expect(logged).toHaveBeenCalledWith("a plain string with private text");
    } finally {
      logged.mockRestore();
      await running.stop();
    }
  });
});
