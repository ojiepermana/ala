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

describe("the HTTP engine suite catches broken engines", () => {
  test("an engine that leaks the error text fails the 500 check", async () => {
    const logged = spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(check("answers 500 when the app fails").run(leaksTheError)).rejects.toThrow();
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
    await expect(check("stops gracefully").run(stopsTooEarly)).rejects.toThrow();
  });
});

test("the suite reaches the http folder through import type only", async () => {
  const source = await Bun.file(new URL("./http-engine.ts", import.meta.url)).text();
  const httpImports = source.split("\n").filter((line) => line.includes('"../../http/'));
  expect(httpImports.length).toBeGreaterThan(0);
  for (const line of httpImports) expect(line).toStartWith("import type ");
});
