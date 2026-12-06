// The reference wiring (spec 0005, AC-13): the store behind a contract token,
// the transient id maker it needs, the scoped audit trail, and app.stop()
// disposing the singletons in reverse creation order. Since spec 0008 the audit
// log comes from its own provider, which a test replaces with a fake.

import { describe, expect, test } from "bun:test";
import { defineProvider } from "ala-js";
import { createLogger } from "ala-js/logging";
import { fakeLogSink } from "ala-js/testing";
import { auditTrail, memoryAuditLog, type AuditLog } from "./audit.ts";
import { createReferenceApp } from "./app.ts";
import { memoryEmployeeStore } from "./modules/employee/index.ts";
import { Employees, IdMaker, wiring } from "./wiring.ts";

const post = (app: { fetch(request: Request): Response | Promise<Response> }, name: string) =>
  app.fetch(
    new Request("http://ala.test/employees", { method: "POST", body: JSON.stringify({ name }) }),
  );

/** A provider that adds `log` in place of the real audit log, and closes it at shutdown. */
const fakeAuditLog = (log: AuditLog, onStop: () => void = () => {}) =>
  defineProvider({
    name: "auditLog",
    setup: () => ({
      provide: { auditLog: log },
      stop: () => {
        onStop();
        log.close();
      },
    }),
  });

describe("the reference wiring (AC-13)", () => {
  test("boot, POST, GET, stop: the store, then the audit log, then the logger", async () => {
    const order: string[] = [];
    const log = memoryAuditLog();
    const sink = fakeLogSink();
    const app = await createReferenceApp({
      logger: createLogger({ sinks: [sink] }),
      auditLog: fakeAuditLog(log, () => order.push(`auditLog (logger closed: ${sink.closed})`)),
      configure: (builder) =>
        builder.override(Employees, {
          needs: [IdMaker],
          make: (nextId) => memoryEmployeeStore(nextId),
          dispose: (store) => {
            order.push("employees");
            store.close();
          },
        }),
    });
    const created = await post(app, "Sam");
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({ id: 1, name: "Sam" });
    const read = await app.fetch(new Request("http://ala.test/employees/1"));
    expect(await read.json()).toEqual({ id: 1, name: "Sam" });

    const [requestId] = [...log.trails.keys()];
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(log.trails.get(requestId!)?.map((entry) => entry.action)).toEqual([
      "employee.create.started",
      "employee.created",
    ]);

    await app.stop();
    expect(order).toEqual(["employees", "auditLog (logger closed: 0)"]);
    expect(log.closed).toBe(true);
    expect(sink.closed).toBe(1);
  });

  test("provide holds the id maker and the store, and no scoped value", async () => {
    const built = await wiring(memoryAuditLog()).build();
    expect(Object.keys(built.provide)).toEqual(["idMaker", "employees"]);
    const counter = built.provide.idMaker();
    expect([counter(), counter()]).toEqual([1, 2]);
    expect(built.provide.idMaker()()).toBe(1);
    await built.stop();
  });

  test("the real store is emptied when the app stops", async () => {
    const built = await wiring(memoryAuditLog()).build();
    const created = await built.provide.employees.insert("Sam");
    await built.stop();
    expect(await built.provide.employees.find(created.id)).toBeUndefined();
  });
});

// Spec 0007, AC-15, and spec 0008, AC-10: bootApp closes the logger once, last.
describe("the logger singleton", () => {
  test("app.stop() closes the logger once, after the store and the audit log", async () => {
    const order: string[] = [];
    const sink = fakeLogSink();
    const logger = createLogger({ sinks: [sink] });
    const app = await createReferenceApp({
      logger,
      configure: (builder) =>
        builder.override(Employees, {
          needs: [IdMaker],
          make: (nextId) => memoryEmployeeStore(nextId),
          dispose: (store) => {
            order.push(`employees (logger closed: ${sink.closed})`);
            store.close();
          },
        }),
    });
    await post(app, "Sam");
    expect(sink.records.map((record) => record.message)).toEqual(["Employee created."]);
    await app.stop();
    await app.stop();
    expect(order).toEqual(["employees (logger closed: 0)"]);
    expect(sink.closed).toBe(1);
  });
});

describe("the audit trail", () => {
  test("outside a scope an entry has no request id, and flush writes once", () => {
    const log = memoryAuditLog();
    const trail = auditTrail("r1", log);
    trail.record("x");
    trail.flush();
    expect(log.trails.get("r1")).toEqual([{ action: "x", seenRequestId: undefined }]);
  });
});

// Gaps found by /test: what writes to the audit log, and what does not.
const appWithLog = async () => {
  const log = memoryAuditLog();
  const app = await createReferenceApp({
    scopeMetadata: (request) => ({ requestId: request.headers.get("x-id") ?? "none" }),
    auditLog: fakeAuditLog(log),
  });
  return { app, log };
};

describe("what reaches the audit log (AC-13)", () => {
  test("a GET opens no audit trail, so nothing is written", async () => {
    const { app, log } = await appWithLog();
    await app.fetch(new Request("http://ala.test/employees/1"));
    expect(log.trails.size).toBe(0);
  });

  test("a POST that fails validation never reaches the handler, so nothing is written", async () => {
    const { app, log } = await appWithLog();
    const response = await post(app, " ");
    expect(response.status).toBe(422);
    expect(log.trails.size).toBe(0);
  });

  test("the audit log appends when one request id is written twice", () => {
    const log = memoryAuditLog();
    log.write("r1", [{ action: "one", seenRequestId: "r1" }]);
    log.write("r1", [{ action: "two", seenRequestId: "r1" }]);
    expect(log.trails.get("r1")?.map((entry) => entry.action)).toEqual(["one", "two"]);
  });
});

describe("the audit trail's request id (review nit)", () => {
  test("a custom scopeMetadata without requestId files entries under unknown", async () => {
    const log = memoryAuditLog();
    const app = await createReferenceApp({
      scopeMetadata: () => ({ tenant: "t1" }),
      auditLog: fakeAuditLog(log),
    });
    await post(app, "Sam");
    expect([...log.trails.keys()]).toEqual(["unknown"]);
    await app.stop();
  });
});
