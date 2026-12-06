// The kernel (spec 0004): matching, the problem shape, body validation, result
// mapping, error mapping, and the boot checks on route records.

import { describe, expect, spyOn, test } from "bun:test";
import { createKernel, HttpError, type Route, type StandardSchemaV1 } from "./index.ts";
import { createLogger } from "../logging/index.ts";
import { fakeLogSink } from "../testing/index.ts";

const ok = () => ({ ok: true });
const url = (path: string) => `http://ala.test${path}`;
const send = (routes: Route[], path: string, init?: RequestInit) =>
  createKernel(routes).fetch(new Request(url(path), init));

const route = (
  method: Route["method"],
  path: string,
  handler: Route["handler"],
  extra = {},
): Route => ({
  method,
  path,
  handler,
  ...extra,
});

/** A hand written schema: `name` must be a nonblank string. Records how often it ran. */
function nameSchema() {
  const calls = { count: 0 };
  const schema: StandardSchemaV1<unknown, { name: string }> = {
    "~standard": {
      version: 1,
      vendor: "test",
      validate(value) {
        calls.count++;
        const name = (value as { name?: unknown } | null)?.name;
        if (typeof name === "string" && name.trim() !== "") return { value: { name: name.trim() } };
        return { issues: [{ message: "Name must not be blank", path: [{ key: "name" }] }] };
      },
    },
  };
  return { schema, calls };
}

/** A schema that always fails with the given issues. */
const failing = (issues: StandardSchemaV1.Issue[]): StandardSchemaV1 => ({
  "~standard": { version: 1, vendor: "test", validate: () => ({ issues }) },
});

async function expectProblem(response: Response, status: number, body: Record<string, unknown>) {
  expect(response.status).toBe(status);
  expect(response.headers.get("content-type")).toBe("application/problem+json");
  expect(await response.json()).toEqual({ type: "about:blank", status, ...body });
}

describe("matching (AC-6)", () => {
  test("a path no route matches answers 404", async () => {
    await expectProblem(await send([route("GET", "/a", ok)], "/b"), 404, { title: "Not Found" });
  });

  test("a path that matches under other methods answers 405 with Allow in declared order", async () => {
    const routes = [
      route("POST", "/x/:id", ok),
      route("PUT", "/x/:key", ok),
      route("POST", "/x/static", ok),
    ];
    const response = await send(routes, "/x/static", { method: "GET" });
    await expectProblem(response, 405, { title: "Method Not Allowed" });
    expect(response.headers.get("allow")).toBe("POST, PUT");
  });

  test("matching is exact: trailing slash and case matter", async () => {
    const routes = [route("GET", "/employees", ok), route("GET", "/employees/:id", ok)];
    expect((await send(routes, "/employees/")).status).toBe(404);
    expect((await send(routes, "/Employees")).status).toBe(404);
    expect((await send(routes, "/employees")).status).toBe(200);
  });

  test("the root pattern matches only /", async () => {
    const routes = [route("GET", "/", ok)];
    expect((await send(routes, "/")).status).toBe(200);
    expect((await send(routes, "/a")).status).toBe(404);
  });

  test("routes are tried in declared order and the first match wins", async () => {
    const routes = [route("GET", "/x/:id", () => "param"), route("GET", "/x/me", () => "static")];
    expect(await (await send(routes, "/x/me")).json()).toBe("param");
  });

  test("parameters are decoded, and an undecodable one answers 400 with no detail", async () => {
    const routes = [route("GET", "/x/:id", ({ params }: { params: { id: string } }) => params)];
    expect(await (await send(routes, "/x/a%20b")).json()).toEqual({ id: "a b" });
    await expectProblem(await send(routes, "/x/%E0"), 400, { title: "Bad Request" });
  });

  test("static segments are compared raw, with no decoding", async () => {
    const routes = [route("GET", "/a b", ok)];
    expect((await send(routes, "/a%20b")).status).toBe(404);
  });
});

describe("boot checks", () => {
  test.each([
    ["employees", "start with /"],
    ["/a//b", "empty segment"],
    ["/a/", "empty segment"],
    ["/a/:1x", "must match"],
    ["/a/:", "must match"],
    ["/a/b:c", "colon may only start"],
    ["/a/:id/:id", "appears twice"],
  ])("pattern %p is rejected", (path, reason) => {
    expect(() => createKernel([route("GET", path, ok)])).toThrow(reason);
  });

  test("two routes with the same method and shape are duplicates", () => {
    expect(() => createKernel([route("GET", "/x/:id", ok), route("GET", "/x/:key", ok)])).toThrow(
      "Two routes are declared for GET /x/:key.",
    );
    expect(() =>
      createKernel([route("GET", "/x/:id", ok), route("POST", "/x/:id", ok)]),
    ).not.toThrow();
  });

  test.each([204, 205, 304, 199, 600, 201.5])("status %p is rejected", (status) => {
    expect(() => createKernel([route("POST", "/x", ok, { status })])).toThrow(
      `Route POST /x declares status ${status}, which the kernel cannot send.`,
    );
  });
});

describe("body validation (AC-4, AC-5)", () => {
  test("valid input reaches the handler as the schema's output", async () => {
    const { schema } = nameSchema();
    const routes = [
      route("POST", "/e", ({ body }: { body: unknown }) => body, { body: schema, status: 201 }),
    ];
    const response = await send(routes, "/e", { method: "POST", body: '{"name":" Sam "}' });
    expect(response.status).toBe(201);
    expect(response.headers.get("content-type")).toStartWith("application/json");
    expect(await response.json()).toEqual({ name: "Sam" });
  });

  test("a failed validation answers 422 and the handler never runs", async () => {
    const { schema } = nameSchema();
    let ran = false;
    const routes = [route("POST", "/e", () => (ran = true), { body: schema })];
    const response = await send(routes, "/e", { method: "POST", body: '{"name":"  "}' });
    await expectProblem(response, 422, {
      title: "Validation failed",
      errors: { name: ["Name must not be blank"] },
    });
    expect(ran).toBe(false);
  });

  test.each([
    ["empty", ""],
    ["not JSON", "{name"],
  ])("a body that is %s answers 400, and neither schema nor handler runs", async (_, body) => {
    const { schema, calls } = nameSchema();
    let ran = false;
    const routes = [route("POST", "/e", () => (ran = true), { body: schema })];
    await expectProblem(await send(routes, "/e", { method: "POST", body }), 400, {
      title: "Bad Request",
      detail: "The request body is not valid JSON.",
    });
    expect(calls.count).toBe(0);
    expect(ran).toBe(false);
  });

  test("issue paths become keys: nested, list items, no path, and prototype names", async () => {
    const schema = failing([
      { message: "city", path: [{ key: "address" }, { key: "city" }] },
      { message: "tag", path: ["tags", 0] },
      { message: "first", path: [] },
      { message: "second" },
      { message: "proto", path: ["__proto__"] },
      { message: "ctor", path: ["constructor"] },
      { message: "city again", path: ["address", "city"] },
    ]);
    const response = await send([route("POST", "/e", () => null, { body: schema })], "/e", {
      method: "POST",
      body: "{}",
    });
    const json = (await response.json()) as { errors: Record<string, string[]> };
    expect(Object.keys(json.errors)).toEqual([
      "address.city",
      "tags.0",
      "body",
      "__proto__",
      "constructor",
    ]);
    expect(json.errors["address.city"]).toEqual(["city", "city again"]);
    expect(json.errors.body).toEqual(["first", "second"]);
    expect(json.errors.__proto__).toEqual(["proto"]);
    expect(json.errors["constructor" as string]).toEqual(["ctor"]);
  });

  test("an async schema is awaited", async () => {
    const schema: StandardSchemaV1 = {
      "~standard": { version: 1, vendor: "test", validate: async (value) => ({ value }) },
    };
    const routes = [route("POST", "/e", ({ body }: { body: unknown }) => body, { body: schema })];
    expect(await (await send(routes, "/e", { method: "POST", body: "[1]" })).json()).toEqual([1]);
  });

  test("the content-type header is not checked", async () => {
    const { schema } = nameSchema();
    const routes = [route("POST", "/e", () => "ok", { body: schema })];
    const response = await send(routes, "/e", {
      method: "POST",
      body: '{"name":"Sam"}',
      headers: { "content-type": "text/plain" },
    });
    expect(response.status).toBe(200);
  });
});

describe("handler results (AC-8)", () => {
  test("plain data is JSON with status 200 by default", async () => {
    const response = await send([route("GET", "/x", () => ({ a: 1 }))], "/x");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ a: 1 });
  });

  test("undefined becomes 204 with no body", async () => {
    const response = await send([route("GET", "/x", () => undefined)], "/x");
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
  });

  test("a returned Response is sent unchanged", async () => {
    const original = new Response("raw", { status: 418, headers: { "x-test": "1" } });
    const response = await send([route("GET", "/x", async () => original)], "/x");
    expect(response).toBe(original);
  });

  test("the handler receives the untouched request", async () => {
    let seen: Request | undefined;
    const request = new Request(url("/x"));
    await createKernel([
      route("GET", "/x", (context: { request: Request }) => void (seen = context.request)),
    ]).fetch(request);
    expect(seen).toBe(request);
  });
});

describe("handler errors (AC-7)", () => {
  test("HttpError maps to its status and title, with detail when given", async () => {
    await expectProblem(
      await send(
        [
          route("GET", "/x", () => {
            throw new HttpError(404);
          }),
        ],
        "/x",
      ),
      404,
      { title: "Not Found" },
    );
    await expectProblem(
      await send(
        [
          route("GET", "/x", () => {
            throw new HttpError(409, "Already exists.");
          }),
        ],
        "/x",
      ),
      409,
      { title: "Conflict", detail: "Already exists." },
    );
    await expectProblem(
      await send(
        [
          route("GET", "/x", () => {
            throw new HttpError(418);
          }),
        ],
        "/x",
      ),
      418,
      { title: "Error" },
    );
  });

  test("HttpError rejects a status outside 400 to 599", () => {
    expect(() => new HttpError(200)).toThrow(RangeError);
    expect(() => new HttpError(404.5)).toThrow(RangeError);
    expect(new HttpError(404)).toBeInstanceOf(Error);
  });

  test.each([
    [
      "throws",
      () => {
        throw new Error("secret-token-123");
      },
    ],
    ["rejects", () => Promise.reject(new Error("secret-token-123"))],
    [
      "returns a circular value",
      () => {
        const a: Record<string, unknown> = {};
        a.self = a;
        return a;
      },
    ],
    ["returns a BigInt", () => 1n],
  ])("a handler that %s gets a bare 500 and the next request is served", async (_, handler) => {
    const spy = spyOn(console, "error").mockImplementation(() => {});
    try {
      const kernel = createKernel([
        route("GET", "/boom", handler),
        route("GET", "/ok", () => "ok"),
      ]);
      const response = await kernel.fetch(new Request(url("/boom")));
      const text = await response.text();
      expect(response.status).toBe(500);
      expect(response.headers.get("content-type")).toBe("application/problem+json");
      expect(JSON.parse(text)).toEqual({
        type: "about:blank",
        title: "Internal Server Error",
        status: 500,
      });
      expect(text).not.toContain("secret");
      expect(spy).toHaveBeenCalledTimes(1);
      expect((await kernel.fetch(new Request(url("/ok")))).status).toBe(200);
    } finally {
      spy.mockRestore();
    }
  });

  // Spec 0007, AC-14: an app without scopes has no metadata, so only method, path, and error.
  test("with a logger and no scopes, the record has method, path, and error only", async () => {
    const spy = spyOn(console, "error").mockImplementation(() => {});
    try {
      const sink = fakeLogSink();
      const kernel = createKernel(
        [
          route("GET", "/boom", () => {
            throw new Error("boom");
          }),
        ],
        { logger: createLogger({ sinks: [sink] }) },
      );
      expect((await kernel.fetch(new Request(url("/boom?q=1")))).status).toBe(500);
      expect(sink.records).toHaveLength(1);
      expect(Object.keys(sink.records[0]!.fields)).toEqual(["method", "path", "error"]);
      expect(sink.records[0]!.fields).toMatchObject({ method: "GET", path: "/boom" });
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  test("a schema whose validate throws is a 500 too", async () => {
    const spy = spyOn(console, "error").mockImplementation(() => {});
    try {
      const schema: StandardSchemaV1 = {
        "~standard": {
          version: 1,
          vendor: "test",
          validate: () => {
            throw new Error("bad");
          },
        },
      };
      const response = await send([route("POST", "/e", () => null, { body: schema })], "/e", {
        method: "POST",
        body: "{}",
      });
      expect(response.status).toBe(500);
    } finally {
      spy.mockRestore();
    }
  });
});
