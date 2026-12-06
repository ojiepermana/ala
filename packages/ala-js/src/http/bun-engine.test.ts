// Native engine details the shared suite does not pin (spec 0003, rules E4, E6 to E8).
// The contract behavior itself is covered by tests/conformance/bun-engine.test.ts.

import { describe, expect, spyOn, test } from "bun:test";
import * as http from "./index.ts";
import { bunEngine, type HttpApp } from "./index.ts";
import { createLogger } from "../logging/index.ts";
import { fakeLogSink } from "../testing/index.ts";

const hello: HttpApp = { fetch: () => new Response("hello") };

describe("ala-js/http public surface", () => {
  test("exports bunEngine, HttpError, and createKernel as its runtime values (AC-1, spec 0004)", () => {
    expect(Object.keys(http)).toEqual(["HttpError", "bunEngine", "createKernel"]);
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

  // Spec 0007, AC-14: with a logger, each bare 500 is one record and console.error is silent.
  test("with a logger, a throw, a rejection, and a non Response give three records", async () => {
    const logged = spyOn(console, "error").mockImplementation(() => {});
    const sink = fakeLogSink();
    const app: HttpApp = {
      fetch(request) {
        const { pathname } = new URL(request.url);
        if (pathname === "/throw") throw new Error("thrown");
        if (pathname === "/reject") return Promise.reject(new Error("rejected"));
        return null as unknown as Response;
      },
    };
    const running = await bunEngine({ logger: createLogger({ sinks: [sink] }) }).serve(app, {
      port: 0,
      hostname: "127.0.0.1",
    });
    try {
      for (const path of ["/throw", "/reject", "/null"]) {
        const response = await fetch(new URL(path, running.url));
        expect(response.status).toBe(500);
        expect(await response.text()).toBe("Internal Server Error");
      }
      expect(
        sink.records.map((record) => [
          record.message,
          (record.fields.error as Record<string, unknown>).message,
        ]),
      ).toEqual([
        ["app.fetch failed.", "thrown"],
        ["app.fetch failed.", "rejected"],
        [
          "app.fetch did not resolve to a Response.",
          "app.fetch resolved to null, which is not a Response.",
        ],
      ]);
      expect(logged).not.toHaveBeenCalled();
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

  for (const nodeEnv of ["development", "production"]) {
    test(`a Response the host cannot send gives the bare 500 with NODE_ENV=${nodeEnv} (E4, E6)`, async () => {
      // A child process, so NODE_ENV is set before the host reads it.
      const script = `
        import { bunEngine } from ${JSON.stringify(new URL("./index.ts", import.meta.url).pathname)};
        const spent = new Response("already read");
        await spent.text();
        console.error = () => {};
        const running = await bunEngine().serve({ fetch: () => spent }, { port: 0, hostname: "127.0.0.1" });
        try {
          const response = await fetch(running.url);
          process.stdout.write(JSON.stringify({
            status: response.status,
            type: response.headers.get("content-type"),
            body: await response.text(),
          }));
        } finally {
          await running.stop();
        }
      `;
      const child = Bun.spawn({
        cmd: [process.execPath, "-e", script],
        env: { ...process.env, NODE_ENV: nodeEnv },
        stdout: "pipe",
        stderr: "pipe",
        timeout: 8_000,
      });
      const [stdout, stderr, exitCode] = await Promise.all([
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
        child.exited,
      ]);
      expect({ exitCode, signal: child.signalCode, stderr }).toEqual({
        exitCode: 0,
        signal: null,
        stderr: "",
      });
      expect(JSON.parse(stdout)).toEqual({
        status: 500,
        type: "text/plain",
        body: "Internal Server Error",
      });
    }, 10_000);
  }
});
