// createApp with scopes (spec 0005, AC-10 and AC-11): one scope per matched
// request, metadata, dispose after the handler, and the app.stop() order. It
// uses the real container, which only a test in core may import (rule 25).

import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { createContainer, scopeMetadata, scopeMetadataToken, token } from "../container/index.ts";
import { get, post } from "../routing/index.ts";
import { HttpError, type Route } from "../http/index.ts";
import { createApp } from "./app.ts";
import { defineModule } from "./module.ts";

const Trail = token<string[]>()("trail");
const url = (path: string) => `http://ala.test${path}`;

const routesModule = (routes: Route[]) =>
  defineModule({ name: "routes", setup: () => ({ routes }) });

let errorSpy: ReturnType<typeof spyOn> | undefined;
afterEach(() => {
  errorSpy?.mockRestore();
  errorSpy = undefined;
});
const silenceErrors = () => (errorSpy = spyOn(console, "error").mockImplementation(() => {}));

describe("a scope per request (AC-10)", () => {
  test("the handler reads a scoped value; each request gets its own", async () => {
    const disposed: string[][] = [];
    const built = await createContainer()
      .scoped(Trail, { make: () => [], dispose: (trail) => void disposed.push(trail) })
      .build();
    const app = createApp({
      scopes: built,
      modules: [
        routesModule([
          get("/hit", ({ scope }) => {
            const trail = scope.get(Trail);
            trail.push("hit");
            return { same: scope.get(Trail) === trail, length: trail.length };
          }),
        ]),
      ],
    });
    expect(await (await app.fetch(new Request(url("/hit")))).json()).toEqual({
      same: true,
      length: 1,
    });
    expect(await (await app.fetch(new Request(url("/hit")))).json()).toEqual({
      same: true,
      length: 1,
    });
    expect(disposed).toEqual([["hit"], ["hit"]]);
  });

  test("the default metadata is a random requestId, readable across an await", async () => {
    const built = await createContainer().build();
    const app = createApp({
      scopes: built,
      modules: [
        routesModule([
          get("/meta", async ({ scope }) => {
            await Bun.sleep(1);
            return { seen: scopeMetadata(), token: scope.get(scopeMetadataToken) };
          }),
        ]),
      ],
    });
    const first = (await (await app.fetch(new Request(url("/meta")))).json()) as {
      seen: { requestId: string };
      token: unknown;
    };
    const second = (await (await app.fetch(new Request(url("/meta")))).json()) as typeof first;
    expect(Object.keys(first.seen)).toEqual(["requestId"]);
    expect(first.seen.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(first.token).toEqual(first.seen);
    expect(second.seen.requestId).not.toBe(first.seen.requestId);
  });

  test("scopeMetadata(request) on createApp replaces the default", async () => {
    const built = await createContainer().build();
    const app = createApp({
      scopes: built,
      scopeMetadata: (request) => ({ tenant: request.headers.get("x-tenant") }),
      modules: [routesModule([get("/meta", () => scopeMetadata())])],
    });
    const response = await app.fetch(new Request(url("/meta"), { headers: { "x-tenant": "t1" } }));
    expect(await response.json()).toEqual({ tenant: "t1" });
  });

  test("body validation runs inside the scope", async () => {
    const built = await createContainer().build();
    let seenInValidate: unknown;
    const app = createApp({
      scopes: built,
      scopeMetadata: () => ({ id: "v" }),
      modules: [
        routesModule([
          post(
            "/things",
            {
              body: {
                "~standard": {
                  version: 1,
                  vendor: "test",
                  validate: (value: unknown) => {
                    seenInValidate = scopeMetadata();
                    return { value };
                  },
                },
              },
            },
            () => undefined,
          ),
        ]),
      ],
    });
    await app.fetch(new Request(url("/things"), { method: "POST", body: "{}" }));
    expect(seenInValidate).toEqual({ id: "v" });
  });

  test.each([
    ["null", () => null],
    ["a promise", () => Promise.resolve({})],
    ["a string", () => "id"],
    ["an array", () => []],
  ])("a scopeMetadata that returns %s answers 500", async (_, metadataOf) => {
    silenceErrors();
    const built = await createContainer().build();
    const app = createApp({
      scopes: built,
      scopeMetadata: metadataOf as unknown as () => Record<string, unknown>,
      modules: [routesModule([get("/x", () => "never")])],
    });
    expect((await app.fetch(new Request(url("/x")))).status).toBe(500);
    expect(errorSpy).toHaveBeenCalledWith(
      new TypeError("scopeMetadata must return a plain object."),
    );
  });

  test("404, 405, and a bad param open no scope", async () => {
    let opened = 0;
    const built = await createContainer().build();
    const app = createApp({
      scopes: { scope: (metadata) => (opened++, built.scope(metadata)) },
      modules: [routesModule([get("/things/:id", () => "x")])],
    });
    await app.fetch(new Request(url("/nope")));
    await app.fetch(new Request(url("/things/1"), { method: "DELETE" }));
    await app.fetch(new Request(url("/things/%E0%A4%A")));
    expect(opened).toBe(0);
  });

  test("a handler that throws still disposes its scope, and HttpError keeps its status", async () => {
    silenceErrors();
    const disposed: string[] = [];
    const built = await createContainer()
      .scoped(Trail, { make: () => [], dispose: () => void disposed.push("trail") })
      .build();
    const app = createApp({
      scopes: built,
      modules: [
        routesModule([
          get("/boom", ({ scope }) => {
            scope.get(Trail);
            throw new Error("boom");
          }),
          get("/teapot", ({ scope }) => {
            scope.get(Trail);
            throw new HttpError(409);
          }),
        ]),
      ],
    });
    expect((await app.fetch(new Request(url("/boom")))).status).toBe(500);
    expect((await app.fetch(new Request(url("/teapot")))).status).toBe(409);
    expect(disposed).toEqual(["trail", "trail"]);
  });

  test("a scope dispose that rejects is logged and leaves the response as it was", async () => {
    silenceErrors();
    const built = await createContainer()
      .scoped(Trail, {
        make: () => [],
        dispose: () => Promise.reject(new Error("dispose failed")),
      })
      .build();
    const app = createApp({
      scopes: built,
      modules: [routesModule([get("/x", ({ scope }) => (scope.get(Trail), { ok: true }))])],
    });
    const response = await app.fetch(new Request(url("/x")));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect((errorSpy!.mock.calls[0]![0] as AggregateError).message).toBe(
      "1 dispose hook(s) failed.",
    );
  });

  test("a request after app.stop() answers 500", async () => {
    silenceErrors();
    const built = await createContainer().build();
    const app = createApp({ scopes: built, modules: [routesModule([get("/x", () => "x")])] });
    await app.stop();
    expect((await app.fetch(new Request(url("/x")))).status).toBe(500);
  });
});

describe("app.stop() with scopes (AC-10)", () => {
  test("module hooks run in reverse first, then the container", async () => {
    const log: string[] = [];
    const built = await createContainer()
      .singleton(Trail, { make: () => [], dispose: () => void log.push("container") })
      .build();
    const app = createApp({
      scopes: built,
      provide: built.provide,
      modules: [
        defineModule({ name: "one", setup: () => ({ stop: () => void log.push("one") }) }),
        defineModule({ name: "two", setup: () => ({ stop: () => void log.push("two") }) }),
      ],
    });
    await app.stop();
    expect(log).toEqual(["two", "one", "container"]);
  });

  test("failures from modules and the container are flattened into one AggregateError", async () => {
    const moduleFailure = new Error("module");
    const first = new Error("first");
    const second = new Error("second");
    const A = token<number>()("a");
    const B = token<number>()("b");
    const built = await createContainer()
      .singleton(A, { make: () => 1, dispose: () => Promise.reject(second) })
      .singleton(B, { make: () => 2, dispose: () => Promise.reject(first) })
      .build();
    const app = createApp({
      scopes: built,
      modules: [
        defineModule({
          name: "one",
          setup: () => ({
            stop() {
              throw moduleFailure;
            },
          }),
        }),
      ],
    });
    const error = (await app.stop().catch((reason: unknown) => reason)) as AggregateError;
    expect(error.message).toBe("3 stop hook(s) failed.");
    expect(error.errors).toEqual([moduleFailure, first, second]);
  });

  test("a scopes stop that throws a plain error adds it as is", async () => {
    const failure = new Error("plain");
    const app = createApp({
      scopes: {
        scope: () => {
          throw new Error("unused");
        },
        stop: () => Promise.reject(failure),
      },
      modules: [],
    });
    const error = (await app.stop().catch((reason: unknown) => reason)) as AggregateError;
    expect(error.message).toBe("1 stop hook(s) failed.");
    expect(error.errors).toEqual([failure]);
  });
});

describe("an app without scopes (AC-11)", () => {
  test("scopeMetadata without scopes is a boot error", () => {
    expect(() =>
      createApp({ scopeMetadata: () => ({ id: "x" }), modules: [routesModule([])] }),
    ).toThrow("scopeMetadata needs scopes. Pass a built container as scopes to createApp.");
  });

  test("context.scope.get() and run() throw the documented message; dispose resolves", async () => {
    silenceErrors();
    const message = "This app has no scopes. Pass a built container as scopes to createApp.";
    let disposeResult: unknown = "unset";
    const app = createApp({
      modules: [
        routesModule([
          get("/get", ({ scope }) => scope.get(Trail)),
          get("/run", ({ scope }) => scope.run(() => 1)),
          get("/dispose", async ({ scope }) => {
            disposeResult = await scope.dispose();
            return undefined;
          }),
        ]),
      ],
    });
    expect((await app.fetch(new Request(url("/get")))).status).toBe(500);
    expect(errorSpy).toHaveBeenLastCalledWith(new Error(message));
    expect((await app.fetch(new Request(url("/run")))).status).toBe(500);
    expect(errorSpy).toHaveBeenLastCalledWith(new Error(message));
    expect((await app.fetch(new Request(url("/dispose")))).status).toBe(204);
    expect(disposeResult).toBeUndefined();
  });

  test("scopeMetadata() is undefined inside a handler", async () => {
    const app = createApp({
      modules: [routesModule([get("/x", () => ({ meta: scopeMetadata() ?? null }))])],
    });
    expect(await (await app.fetch(new Request(url("/x")))).json()).toEqual({ meta: null });
  });
});

// Gaps found by /test.
describe("more of the kernel flow (AC-10)", () => {
  test("a metadata object with a null prototype is accepted", async () => {
    const built = await createContainer().build();
    const app = createApp({
      scopes: built,
      scopeMetadata: () =>
        Object.assign(Object.create(null) as Record<string, unknown>, { id: "n" }),
      modules: [routesModule([get("/x", () => ({ id: scopeMetadata()?.id }))])],
    });
    const response = await app.fetch(new Request(url("/x")));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: "n" });
  });

  test("a body that fails validation still disposes the scope it opened", async () => {
    let opened = 0;
    let disposed = 0;
    const built = await createContainer().build();
    const app = createApp({
      scopes: {
        scope(metadata) {
          opened++;
          const scope = built.scope(metadata);
          return { ...scope, dispose: () => (disposed++, scope.dispose()) };
        },
      },
      modules: [
        routesModule([
          post(
            "/things",
            {
              body: {
                "~standard": {
                  version: 1,
                  vendor: "test",
                  validate: () => ({ issues: [{ message: "nope" }] }),
                },
              },
            },
            () => "never",
          ),
        ]),
      ],
    });
    const response = await app.fetch(new Request(url("/things"), { method: "POST", body: "{}" }));
    expect(response.status).toBe(422);
    expect([opened, disposed]).toEqual([1, 1]);
  });

  test("the scope is disposed only after an async handler settles", async () => {
    const events: string[] = [];
    const built = await createContainer()
      .scoped(Trail, { make: () => [], dispose: () => void events.push("disposed") })
      .build();
    const app = createApp({
      scopes: built,
      modules: [
        routesModule([
          get("/slow", async ({ scope }) => {
            scope.get(Trail);
            await Bun.sleep(5);
            events.push("handler done");
            return "ok";
          }),
        ]),
      ],
    });
    await app.fetch(new Request(url("/slow")));
    expect(events).toEqual(["handler done", "disposed"]);
  });

  test("a handler that returns a Response gets it through unchanged", async () => {
    const built = await createContainer().build();
    const app = createApp({
      scopes: built,
      modules: [routesModule([get("/r", () => new Response("raw", { status: 418 }))])],
    });
    const response = await app.fetch(new Request(url("/r")));
    expect(response.status).toBe(418);
    expect(await response.text()).toBe("raw");
  });
});
