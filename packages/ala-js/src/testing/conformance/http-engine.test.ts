// Proves the HTTP engine suite can fail (spec 0003, AC-7): each broken engine
// makes the check that pins its defect reject.

import { describe, expect, spyOn, test } from "bun:test";
import { bunEngine, type HttpApp, type HttpEngine } from "../../http/index.ts";
import { HTTP_ENGINE_CHECKS, type EngineCheck } from "./http-engine.ts";

function check(name: string): EngineCheck {
  const found = HTTP_ENGINE_CHECKS.find((candidate) => candidate.name === name);
  if (found === undefined) throw new Error(`no check named ${JSON.stringify(name)}`);
  return found;
}

/** An engine that serves a wrapped app through the native engine. */
function wrapping(name: string, wrap: (app: HttpApp) => HttpApp): () => HttpEngine {
  return () => ({
    name,
    serve: (app, options) => bunEngine().serve(wrap(app), options),
  });
}

/** Catches errors itself and sends their text to the client. */
const leaksTheError = wrapping("leaks-the-error", (app) => ({
  async fetch(request) {
    try {
      return await app.fetch(request);
    } catch (error) {
      return new Response(String(error), {
        status: 500,
        headers: { "content-type": "text/plain" },
      });
    }
  },
}));

/** Reads the whole body before it answers. */
const buffersTheStream = wrapping("buffers-the-stream", (app) => ({
  async fetch(request) {
    const response = await app.fetch(request);
    return new Response(await response.arrayBuffer(), response);
  },
}));

/** Resolves stop at once, before requests in flight finish. */
const stopsTooEarly = (): HttpEngine => ({
  name: "stops-too-early",
  async serve(app, options) {
    const running = await bunEngine().serve(app, options);
    return {
      url: running.url,
      stop() {
        void running.stop();
        return Promise.resolve();
      },
    };
  },
});

/** Serves a bad port on a free one instead of rejecting. */
const clampsThePort = (): HttpEngine => ({
  name: "clamps-the-port",
  serve: (app, options) =>
    bunEngine().serve(app, {
      ...options,
      port: Number.isInteger(options.port) && options.port <= 65535 ? options.port : 0,
    }),
});

/** Reports port 0 instead of the real port. */
const reportsZero = (): HttpEngine => ({
  name: "reports-zero",
  async serve(app, options) {
    const running = await bunEngine().serve(app, options);
    const url = new URL(running.url.href);
    url.port = "0";
    return { url, stop: () => running.stop() };
  },
});

describe("the HTTP engine suite catches broken engines", () => {
  test("an engine that leaks the error text fails the 500 check", async () => {
    const logged = spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(check("answers 500 when the app fails").run(leaksTheError)).rejects.toThrow(
        "expected the bare 500",
      );
    } finally {
      logged.mockRestore();
    }
  });

  test("an engine that buffers the body fails the stream check", async () => {
    await expect(check("passes a streamed body through").run(buffersTheStream)).rejects.toThrow(
      "buffers the stream",
    );
  });

  test("an engine whose stop does not wait fails the graceful stop check", async () => {
    await expect(check("stops gracefully").run(stopsTooEarly)).rejects.toThrow(
      "stop() resolved while a request was still in flight",
    );
  });

  test("an engine that rewrites headers fails the unchanged Response check", async () => {
    const dropsCookies = wrapping("drops-cookies", (app) => ({
      async fetch(request) {
        const response = await app.fetch(request);
        const headers = new Headers(response.headers);
        headers.delete("set-cookie");
        return new Response(response.body, { status: response.status, headers });
      },
    }));
    await expect(check("returns the app's Response unchanged").run(dropsCookies)).rejects.toThrow(
      "both Set-Cookie headers must arrive unchanged",
    );
  });

  test("an engine that accepts a bad port fails, and its stray server is stopped", async () => {
    await expect(check("rejects a bad port").run(clampsThePort)).rejects.toThrow(
      "serve should reject port 70000",
    );
  });

  test("an engine that reports port 0 fails the real port check", async () => {
    await expect(check("reports the real port").run(reportsZero)).rejects.toThrow(
      "url must carry the real port",
    );
  });
});

test("the checks follow the spec 0003 suite table, in order", () => {
  expect(HTTP_ENGINE_CHECKS.map((c) => c.name)).toEqual([
    "hands the app a standard Request",
    "returns the app's Response unchanged",
    "reports the real port",
    "answers 500 when the app fails",
    "rejects a bad port",
    "stops gracefully",
    "passes a streamed body through",
  ]);
});

test("ala-js/testing exports the suites, the fakes, and the test signer, not the internal check lists", async () => {
  const testing = await import("../index.ts");
  expect(Object.keys(testing).toSorted()).toEqual([
    "fakeLogSink",
    "httpEngineConformance",
    "logSinkConformance",
    "testKey",
    "testSigner",
  ]);
});

test("the suite reaches the http folder through import type only", async () => {
  const source = await Bun.file(new URL("./http-engine.ts", import.meta.url)).text();
  const httpImports = source.split("\n").filter((line) => line.includes('"../../http/'));
  expect(httpImports.length).toBeGreaterThan(0);
  for (const line of httpImports) expect(line).toStartWith("import type ");
});
