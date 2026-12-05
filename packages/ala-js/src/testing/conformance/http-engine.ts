// The HTTP engine conformance suite (spec 0003, AC-7). It is written against the
// contract alone: the http folder is reached through `import type` only.
//
// Each check serves a small app on its own port, talks to it with the global
// fetch, and stops the server in a finally block, so checks share no state and
// run safely under `bun test --parallel`.

import { describe, expect, spyOn, test } from "bun:test";
import type { HttpApp, HttpEngine, RunningServer } from "../../http/index.ts";

/** One named check. It rejects when the engine breaks the contract. */
export type EngineCheck = {
  readonly name: string;
  readonly run: (createEngine: () => HttpEngine) => Promise<void>;
};

const LOCAL = { port: 0, hostname: "127.0.0.1" } as const;
const TEST_TIMEOUT_MS = 5_000;
const FAILURE_BODY = "Internal Server Error";

/** Rejects with `message` when `promise` does not settle within `ms`. */
async function within<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Fails the check with a message that names the broken rule. */
function ensure(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

/** A promise with its resolve function, for gates the check controls. */
function gate(): { promise: Promise<void>; open: () => void } {
  const { promise, resolve } = Promise.withResolvers<void>();
  return { promise, open: () => resolve() };
}

/**
 * Serves `app` on a free local port, runs `use`, and always stops the server. The final
 * stop is bounded, so an engine whose stop() hangs fails with a clear message, and the
 * check's own failure is never hidden behind it.
 */
async function withServer(
  createEngine: () => HttpEngine,
  app: HttpApp,
  use: (running: RunningServer) => Promise<void>,
  beforeStop: () => void = () => {},
): Promise<void> {
  const running = await createEngine().serve(app, LOCAL);
  let failed = false;
  try {
    await use(running);
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    beforeStop();
    const stopped = within(running.stop(), 2_000, "stop() did not resolve within 2 seconds");
    if (failed) await stopped.catch(() => {});
    else await stopped;
  }
}

/** Expects `serve` to reject. A server that starts anyway is stopped before the check fails. */
async function expectServeRejects(serving: Promise<RunningServer>, what: string): Promise<unknown> {
  let running: RunningServer;
  try {
    running = await serving;
  } catch (error) {
    return error;
  }
  await running.stop();
  throw new Error(`serve should reject ${what}, but it started a server at ${running.url.href}`);
}

const pathOf = (request: Request) => new URL(request.url).pathname;

/** Bytes that are not valid UTF 8, so a body decoded as text would not survive. */
const BINARY = new Uint8Array([0x00, 0xff, 0xfe, 0x80, 0xc3, 0x28, 0x01, 0x7f]);

type Seen = {
  isRequest: boolean;
  url: string;
  method: string;
  path: string;
  query: string;
  header: string | null;
  body: Uint8Array;
};

const handsTheAppAStandardRequest: EngineCheck = {
  name: "hands the app a standard Request",
  async run(createEngine) {
    const seen: Seen[] = [];
    const app: HttpApp = {
      async fetch(request) {
        const url = new URL(request.url);
        seen.push({
          isRequest: request instanceof Request,
          url: request.url,
          method: request.method,
          path: url.pathname,
          query: url.search,
          header: request.headers.get("x-ala-check"),
          body: new Uint8Array(await request.arrayBuffer()),
        });
        return new Response("seen");
      },
    };
    await withServer(createEngine, app, async (running) => {
      const get = await fetch(new URL("/items/7?sort=name&page=2", running.url), {
        headers: { "x-ala-check": "get" },
      });
      await get.text();
      const post = await fetch(new URL("/items?draft=yes", running.url), {
        method: "POST",
        headers: { "x-ala-check": "post", "content-type": "text/plain" },
        body: "hello, engine",
      });
      await post.text();
      const binary = await fetch(new URL("/upload", running.url), {
        method: "PUT",
        headers: { "content-type": "application/octet-stream" },
        body: BINARY,
      });
      await binary.text();
    });

    expect(seen).toHaveLength(3);
    const [getSeen, postSeen, binarySeen] = seen as [Seen, Seen, Seen];
    for (const request of seen) {
      expect(request.isRequest).toBe(true);
      expect(URL.canParse(request.url)).toBe(true);
    }
    expect(getSeen).toMatchObject({
      method: "GET",
      path: "/items/7",
      query: "?sort=name&page=2",
      header: "get",
    });
    expect(getSeen.body).toHaveLength(0);
    expect(postSeen).toMatchObject({
      method: "POST",
      path: "/items",
      query: "?draft=yes",
      header: "post",
    });
    expect(new TextDecoder().decode(postSeen.body)).toBe("hello, engine");
    expect(binarySeen.method).toBe("PUT");
    expect(binarySeen.body).toEqual(BINARY);
  },
};

const returnsTheAppsResponseUnchanged: EngineCheck = {
  name: "returns the app's Response unchanged",
  async run(createEngine) {
    const app: HttpApp = {
      fetch(request) {
        if (pathOf(request) === "/empty") return new Response(null, { status: 204 });
        const headers = new Headers({ "x-ala-check": "kept", "content-type": "text/plain" });
        headers.append("set-cookie", "first=1; Path=/");
        headers.append("set-cookie", "second=2; Path=/; HttpOnly");
        return new Response("created body", { status: 201, headers });
      },
    };
    await withServer(createEngine, app, async (running) => {
      const created = await fetch(new URL("/created", running.url));
      expect(created.status).toBe(201);
      expect(created.headers.get("x-ala-check")).toBe("kept");
      const cookies = created.headers.getSetCookie();
      ensure(
        cookies.length === 2 &&
          cookies[0] === "first=1; Path=/" &&
          cookies[1] === "second=2; Path=/; HttpOnly",
        `both Set-Cookie headers must arrive unchanged, got ${JSON.stringify(cookies)}`,
      );
      expect(await created.text()).toBe("created body");

      const empty = await fetch(new URL("/empty", running.url));
      expect(empty.status).toBe(204);
      expect(await empty.text()).toBe("");
    });
  },
};

const reportsTheRealPort: EngineCheck = {
  name: "reports the real port",
  async run(createEngine) {
    let calls = 0;
    const app: HttpApp = {
      fetch() {
        calls += 1;
        return new Response("here");
      },
    };
    await withServer(createEngine, app, async (running) => {
      expect(running.url).toBeInstanceOf(URL);
      ensure(
        running.url.port !== "" && running.url.port !== "0",
        `url must carry the real port, got ${JSON.stringify(running.url.href)}`,
      );
      const response = await fetch(running.url);
      expect(await response.text()).toBe("here");
      expect(calls).toBe(1);
    });
  },
};

const answers500WhenTheAppFails: EngineCheck = {
  name: "answers 500 when the app fails",
  async run(createEngine) {
    const secret = "secret detail that must not leak";
    const app: HttpApp = {
      fetch(request) {
        switch (pathOf(request)) {
          case "/throw":
            throw new Error(secret);
          case "/reject":
            return Promise.reject(new Error(secret));
          case "/value":
            return { secret } as unknown as Response;
          default:
            return new Response("still serving");
        }
      },
    };
    const logged = spyOn(console, "error").mockImplementation(() => {});
    try {
      await withServer(createEngine, app, async (running) => {
        for (const path of ["/throw", "/reject", "/value"]) {
          const response = await fetch(new URL(path, running.url));
          const body = await response.text();
          ensure(
            response.status === 500 && body === FAILURE_BODY,
            `${path} answered ${response.status} ${JSON.stringify(body)}, expected the bare 500`,
          );
          expect(response.headers.get("content-type") ?? "").toStartWith("text/plain");
        }
        const next = await fetch(new URL("/ok", running.url));
        expect(next.status).toBe(200);
        expect(await next.text()).toBe("still serving");
      });
      // The thrown and the rejected error both reach the log; the client saw neither.
      const loggedText = logged.mock.calls.map((call) => call.map(String).join(" "));
      expect(loggedText.filter((text) => text.includes(secret)).length).toBeGreaterThanOrEqual(2);
      expect(logged.mock.calls.length).toBeGreaterThanOrEqual(3);
    } finally {
      logged.mockRestore();
    }
  },
};

const rejectsABadPort: EngineCheck = {
  name: "rejects a bad port",
  async run(createEngine) {
    const app: HttpApp = { fetch: () => new Response("first") };
    for (const port of [70000, -1, 1.5, Number.NaN]) {
      const error = await expectServeRejects(
        createEngine().serve(app, { port, hostname: LOCAL.hostname }),
        `port ${String(port)}`,
      );
      expect(error).toBeInstanceOf(RangeError);
    }
    await withServer(createEngine, app, async (running) => {
      const port = Number(running.url.port);
      const error = await expectServeRejects(
        createEngine().serve(app, { port, hostname: LOCAL.hostname }),
        `a port that is already taken (${port})`,
      );
      expect(error).toBeInstanceOf(Error);
      const still = await fetch(running.url);
      expect(await still.text()).toBe("first");
    });
  },
};

const stopsGracefully: EngineCheck = {
  name: "stops gracefully",
  async run(createEngine) {
    const held = gate();
    const started = gate();
    let calls = 0;
    const app: HttpApp = {
      async fetch(request) {
        calls += 1;
        if (pathOf(request) === "/held") {
          started.open();
          await held.promise;
          return new Response("held body, in full");
        }
        return new Response("warm");
      },
    };
    await withServer(
      createEngine,
      app,
      async (running) => {
        // The warm up leaves an idle keep alive connection, which must not hold stop().
        const warm = await fetch(new URL("/warm", running.url));
        expect(await warm.text()).toBe("warm");

        const heldResponse = fetch(new URL("/held", running.url));
        // Observed below; this keeps an early failure from leaving an unhandled rejection.
        heldResponse.catch(() => {});
        await within(started.promise, 2_000, "the held request never reached the app");

        let stopped = false;
        const stopping = running.stop().then(() => {
          stopped = true;
        });
        await Bun.sleep(50);
        ensure(!stopped, "stop() resolved while a request was still in flight");

        const before = calls;
        const refused = await fetch(new URL("/new", running.url), {
          headers: { connection: "close" },
        }).then(
          async (response) => {
            await response.body?.cancel();
            return false;
          },
          () => true,
        );
        ensure(refused && calls === before, "a new request was served after stop() was called");

        held.open();
        const response = await within(heldResponse, 2_000, "the held request got no response");
        expect(response.status).toBe(200);
        expect(await response.text()).toBe("held body, in full");

        await within(stopping, 2_000, "stop() did not resolve within 2 seconds");
        expect(stopped).toBe(true);
        await within(running.stop(), 2_000, "a second stop() did not resolve");
      },
      held.open,
    );
  },
};

const passesAStreamedBodyThrough: EngineCheck = {
  name: "passes a streamed body through",
  async run(createEngine) {
    const readOne = gate();
    const readTwo = gate();
    const encoder = new TextEncoder();
    const app: HttpApp = {
      fetch() {
        const body = new ReadableStream<Uint8Array>({
          async start(controller) {
            controller.enqueue(encoder.encode("one;"));
            await readOne.promise;
            controller.enqueue(encoder.encode("two;"));
            await readTwo.promise;
            controller.enqueue(encoder.encode("three;"));
            controller.close();
          },
        });
        return new Response(body, { headers: { "content-type": "text/plain" } });
      },
    };
    const openAll = () => {
      readOne.open();
      readTwo.open();
    };
    await withServer(
      createEngine,
      app,
      async (running) => {
        const response = await within(
          fetch(running.url),
          2_000,
          "no response headers before the whole body: the engine buffers the stream",
        );
        const reader = response.body!.getReader();
        const decoder = new TextDecoder();
        let text = "";
        const readUntil = async (marker: string, label: string) => {
          while (!text.includes(marker)) {
            const { done, value } = await within(
              reader.read(),
              2_000,
              `${label} never arrived on its own: the engine buffers the stream`,
            );
            if (done) throw new Error(`the body ended before ${label}`);
            text += decoder.decode(value, { stream: true });
          }
        };
        await readUntil("one;", "chunk 1");
        expect(text).toBe("one;");
        readOne.open();
        await readUntil("two;", "chunk 2");
        expect(text).toBe("one;two;");
        readTwo.open();
        for (;;) {
          const { done, value } = await within(reader.read(), 2_000, "the body never ended");
          if (done) break;
          text += decoder.decode(value, { stream: true });
        }
        expect(text).toBe("one;two;three;");
      },
      openAll,
    );
  },
};

/** The checks, in table order. Internal: `ala-js/testing` exports only the suite. */
export const HTTP_ENGINE_CHECKS: readonly EngineCheck[] = [
  handsTheAppAStandardRequest,
  returnsTheAppsResponseUnchanged,
  reportsTheRealPort,
  answers500WhenTheAppFails,
  rejectsABadPort,
  stopsGracefully,
  passesAStreamedBodyThrough,
];

/**
 * Registers the HTTP engine conformance tests for one engine under `describe(label)`.
 * Call it from a test file only: it imports `bun:test`.
 */
export function httpEngineConformance(label: string, createEngine: () => HttpEngine): void {
  describe(label, () => {
    for (const check of HTTP_ENGINE_CHECKS) {
      test(check.name, () => check.run(createEngine), TEST_TIMEOUT_MS);
    }
  });
}
