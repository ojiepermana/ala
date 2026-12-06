// The proof (spec 0004, AC-13): the employee routes through `app.fetch` with no
// listening port, on an app this test builds with its own store, and one POST
// through `serve` that must agree with the portless path.

import { describe, expect, test } from "bun:test";
import { serve } from "ala-js";
import { createReferenceApp } from "./app.ts";

// Spec 0005: the POST handler reads a scoped audit trail, so each test app is
// built through the container, with its own store.
const freshApp = () => createReferenceApp();

type App = Awaited<ReturnType<typeof freshApp>>;

const post = (app: App, body: string) =>
  app.fetch(new Request("http://ala.test/employees", { method: "POST", body }));
const read = (app: App, id: string) => app.fetch(new Request(`http://ala.test/employees/${id}`));

const problemOf = async (response: Response) => {
  expect(response.headers.get("content-type")).toBe("application/problem+json");
  return (await response.json()) as Record<string, unknown>;
};

describe("POST /employees (AC-2)", () => {
  test("creates Sam with id 1, then the next with id 2", async () => {
    const app = await freshApp();
    const first = await post(app, '{"name":"Sam"}');
    expect(first.status).toBe(201);
    expect(first.headers.get("content-type")).toStartWith("application/json");
    expect(await first.json()).toEqual({ id: 1, name: "Sam" });
    expect(await (await post(app, '{"name":"Kim"}')).json()).toEqual({ id: 2, name: "Kim" });
  });

  test("trims outer spaces and needs no content-type header", async () => {
    const response = await post(await freshApp(), '{"name":"  Sam  "}');
    expect(await response.json()).toEqual({ id: 1, name: "Sam" });
  });
});

describe("GET /employees/:id (AC-3)", () => {
  test("reads back what was created", async () => {
    const app = await freshApp();
    await post(app, '{"name":"Sam"}');
    const response = await read(app, "1");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: 1, name: "Sam" });
  });

  test.each(["2", "abc", "0", "1.5", "01", "1e0", "0x1", "-1", "99999999999999999999"])(
    "id %p answers 404 in the problem shape",
    async (id) => {
      const app = await freshApp();
      await post(app, '{"name":"Sam"}');
      const response = await read(app, id);
      expect(response.status).toBe(404);
      expect(await problemOf(response)).toEqual({
        type: "about:blank",
        title: "Not Found",
        status: 404,
      });
    },
  );
});

describe("validation (AC-4) and malformed bodies (AC-5)", () => {
  test.each(['{"name":""}', '{"name":"   "}'])(
    "%s answers 422 with the blank message",
    async (body) => {
      const response = await post(await freshApp(), body);
      expect(response.status).toBe(422);
      expect(await problemOf(response)).toEqual({
        type: "about:blank",
        title: "Validation failed",
        status: 422,
        errors: { name: ["Name must not be blank"] },
      });
    },
  );

  test("{} answers 422 with a nonempty list of strings for name", async () => {
    const json = await problemOf(await post(await freshApp(), "{}"));
    expect(Object.keys(json).toSorted()).toEqual(["errors", "status", "title", "type"]);
    const { name } = json.errors as { name: unknown[] };
    expect(name.length).toBeGreaterThan(0);
    expect(name.every((message) => typeof message === "string")).toBe(true);
  });

  test("a failed POST stores nothing", async () => {
    const app = await freshApp();
    await post(app, '{"name":" "}');
    await post(app, "{}");
    expect(await (await post(app, '{"name":"Sam"}')).json()).toEqual({ id: 1, name: "Sam" });
  });

  // Value sourcing: an issue with no path is keyed `body`, through the real
  // Valibot schema, not a hand written one. `[]` is not used here: Valibot
  // treats an array as an object and reports the missing `name` instead.
  test.each(["null", '"Sam"'])("a body that is not an object (%s) is keyed body", async (body) => {
    const response = await post(await freshApp(), body);
    expect(response.status).toBe(422);
    const json = await problemOf(response);
    expect(Object.keys(json.errors as object)).toEqual(["body"]);
  });

  test('a name that is not a string ({"name":5}) answers 422 keyed name', async () => {
    const json = await problemOf(await post(await freshApp(), '{"name":5}'));
    expect(json.status).toBe(422);
    expect(Object.keys(json.errors as object)).toEqual(["name"]);
  });

  test.each(["", "{name"])("body %p answers 400", async (body) => {
    const response = await post(await freshApp(), body);
    expect(response.status).toBe(400);
    expect(await problemOf(response)).toEqual({
      type: "about:blank",
      title: "Bad Request",
      status: 400,
      detail: "The request body is not valid JSON.",
    });
  });
});

describe("no match (AC-6)", () => {
  test("an unknown path is 404 and PUT /employees is 405 with Allow: POST", async () => {
    const app = await freshApp();
    expect((await app.fetch(new Request("http://ala.test/nope"))).status).toBe(404);
    const response = await app.fetch(new Request("http://ala.test/employees", { method: "PUT" }));
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("POST");
  });
});

describe("two apps (AC-9)", () => {
  test("an employee created in one app is a 404 in the other", async () => {
    const first = await freshApp();
    const second = await freshApp();
    await post(first, '{"name":"Sam"}');
    expect((await read(second, "1")).status).toBe(404);
  });
});

describe("the served path (AC-13)", () => {
  test("the same POST through serve gives the same status and body", async () => {
    const portless = await post(await freshApp(), '{"name":"Sam"}');
    const running = await serve(await freshApp(), {
      port: 0,
      hostname: "127.0.0.1",
      signals: false,
    });
    try {
      const served = await fetch(new URL("employees", running.url), {
        method: "POST",
        body: '{"name":"Sam"}',
      });
      expect(served.status).toBe(portless.status);
      expect(await served.json()).toEqual(await portless.json());
    } finally {
      await running.stop();
    }
  });
});
