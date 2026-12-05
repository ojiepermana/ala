// AC-10: a missing dependency is a type error under `bun check`, and the same
// call throws at boot when the types are bypassed. Each `@ts-expect-error` is
// paired with a runtime check of the exact message, so this file passes under
// both `bun check` and `bun test`.

import { describe, expect, test } from "bun:test";
import { createApp } from "./app.ts";
import { defineModule, type Module } from "./module.ts";

interface Store {
  readonly label: string;
}
interface Clock {
  now(): number;
}

const employee = defineModule({
  name: "employee",
  setup({ employees }: { employees: Store }) {
    void employees.label;
    return {};
  },
});

const audit = defineModule({
  name: "audit",
  setup({ clock }: { clock: Clock }) {
    void clock;
    return {};
  },
});

const health = defineModule({
  name: "health",
  setup() {
    return {};
  },
});

/** Called inside the modules list, so its type is inferred in that context. */
const inlineEmployee = () =>
  defineModule({
    name: "employee",
    setup: ({ employees }: { employees: Store }) => (void employees.label, {}),
  });

const store: Store = { label: "memory" };
const clock: Clock = { now: () => 0 };
const MISSING = `Module "employee" needs "employees", but createApp was given no such key in provide.`;

describe("createApp typing (AC-10)", () => {
  test("one module with its need provided", () => {
    expect(() => createApp({ modules: [employee], provide: { employees: store } })).not.toThrow();
  });

  test("one module with its need missing", () => {
    // @ts-expect-error: provide lacks "employees".
    expect(() => createApp({ modules: [employee], provide: {} })).toThrow(MISSING);
  });

  test("one module with provide left out", () => {
    // @ts-expect-error: provide is required when a module needs something.
    expect(() => createApp({ modules: [employee] })).toThrow(MISSING);
  });

  test("two modules with different needs", () => {
    expect(() =>
      createApp({ modules: [employee, audit], provide: { employees: store, clock } }),
    ).not.toThrow();
  });

  test("two modules, one need missing", () => {
    // @ts-expect-error: provide lacks "employees", which the first module needs.
    expect(() => createApp({ modules: [employee, audit], provide: { clock } })).toThrow(MISSING);
  });

  test("a module that needs nothing may leave provide out", () => {
    expect(() => createApp({ modules: [health] })).not.toThrow();
    expect(() => createApp({ modules: [health], provide: {} })).not.toThrow();
  });

  test("provide may hold keys no module reads", () => {
    expect(() =>
      createApp({ modules: [employee, health], provide: { employees: store, unused: 1 } }),
    ).not.toThrow();
  });

  test("a module written inline keeps its needs", () => {
    expect(() =>
      createApp({ modules: [inlineEmployee()], provide: { employees: store } }),
    ).not.toThrow();
    expect(() =>
      createApp({
        modules: [
          defineModule({
            name: "employee",
            setup: ({ employees }: { employees: Store }) => (void employees, {}),
          }),
        ],
        // @ts-expect-error: provide lacks "employees", which the inline module needs.
        provide: {},
      }),
    ).toThrow(MISSING);
  });

  test("a bare Module has erased needs, so only the boot guard checks it", () => {
    const erased: Module = employee as unknown as Module;
    expect(() => createApp({ modules: [erased] })).toThrow(MISSING);
  });

  test("a wrongly typed value is a type error", () => {
    // @ts-expect-error: "employees" must be a Store.
    expect(() => createApp({ modules: [employee], provide: { employees: 1 } })).not.toThrow();
  });
});
