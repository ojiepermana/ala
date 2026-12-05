import { describe, expect, test } from "bun:test";
import type { StandardSchemaV1 } from "../http/index.ts";
import * as route from "./index.ts";

const handler = () => null;

const schema: StandardSchemaV1<unknown, { name: string }> = {
  "~standard": { version: 1, vendor: "test", validate: () => ({ value: { name: "x" } }) },
};

describe("ala-js/routing", () => {
  test("exports get and post only", () => {
    expect(Object.keys(route)).toEqual(["get", "post"]);
  });

  test("get returns a plain GET record", () => {
    expect(route.get("/a/:id", handler)).toEqual({ method: "GET", path: "/a/:id", handler });
  });

  test("post with a handler only has no body schema", () => {
    expect(route.post("/a", handler)).toEqual({ method: "POST", path: "/a", handler });
  });

  test("post with options carries the schema and status", () => {
    const record = route.post("/a", { body: schema, status: 201 }, handler);
    expect(record).toEqual({ method: "POST", path: "/a", body: schema, status: 201, handler });
  });

  test("post with options but no handler throws", () => {
    const loose = route.post as (path: string, options: unknown) => unknown;
    expect(() => loose("/a", { body: schema })).toThrow(TypeError);
  });

  test("handler context types follow the path and the schema", () => {
    route.get("/a/:id/:slug", ({ params }) => {
      const id: string = params.id;
      const slug: string = params.slug;
      // @ts-expect-error: no such parameter.
      void params.other;
      return [id, slug];
    });
    route.post("/a", { body: schema }, ({ body }) => {
      const name: string = body.name;
      // @ts-expect-error: the schema's output has no age.
      void body.age;
      return name;
    });
    route.post("/a", ({ body }) => {
      const none: undefined = body;
      return none;
    });
  });
});
