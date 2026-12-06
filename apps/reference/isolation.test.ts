// The isolation proof (spec 0005, AC-9): two requests with distinct identities
// are held at the same await inside the store, released in reverse order, and
// each must see only its own scoped audit trail and its own metadata.

import { expect, test } from "bun:test";
import { AuditLogToken, memoryAuditLog } from "./audit.ts";
import { createReferenceApp } from "./app.ts";
import { memoryEmployeeStore } from "./modules/employee/index.ts";
import { Employees, IdMaker } from "./wiring.ts";

/** A store whose insert waits at a gate per name, and reports when every expected call arrived. */
function gatedStore(nextId: () => number, expected: number) {
  const inner = memoryEmployeeStore(nextId);
  const gates = new Map<string, () => void>();
  const { promise: allArrived, resolve: arrived } = Promise.withResolvers<void>();
  return {
    allArrived,
    release: (name: string) => gates.get(name)!(),
    store: {
      ...inner,
      async insert(name: string) {
        const { promise, resolve } = Promise.withResolvers<void>();
        gates.set(name, resolve);
        if (gates.size === expected) arrived();
        await promise;
        return inner.insert(name);
      },
    },
  };
}

test("two interleaved requests never see each other's scoped state (AC-9)", async () => {
  const log = memoryAuditLog();
  let gated: ReturnType<typeof gatedStore> | undefined;
  const app = await createReferenceApp({
    scopeMetadata: (request) => ({ requestId: request.headers.get("x-test-id") }),
    configure: (builder) =>
      builder
        .override(Employees, {
          needs: [IdMaker],
          make: (nextId) => (gated = gatedStore(nextId, 2)).store,
        })
        .override(AuditLogToken, { make: () => log }),
  });

  try {
    const send = (id: string, name: string) =>
      app.fetch(
        new Request("http://ala.test/employees", {
          method: "POST",
          headers: { "x-test-id": id },
          body: JSON.stringify({ name }),
        }),
      );

    const first = send("req-a", "Ann");
    const second = send("req-b", "Ben");
    await gated!.allArrived;
    // Both handlers now wait at the same await. Release the second one first.
    gated!.release("Ben");
    gated!.release("Ann");
    const [a, b] = await Promise.all([first, second]);

    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(await b.json()).toEqual({ id: 1, name: "Ben" });
    expect(await a.json()).toEqual({ id: 2, name: "Ann" });

    expect([...log.trails.keys()].toSorted()).toEqual(["req-a", "req-b"]);
    expect(log.trails.get("req-a")).toEqual([
      { action: "employee.create.started", seenRequestId: "req-a" },
      { action: "employee.created", seenRequestId: "req-a" },
    ]);
    expect(log.trails.get("req-b")).toEqual([
      { action: "employee.create.started", seenRequestId: "req-b" },
      { action: "employee.created", seenRequestId: "req-b" },
    ]);
  } finally {
    await app.stop();
  }
});
