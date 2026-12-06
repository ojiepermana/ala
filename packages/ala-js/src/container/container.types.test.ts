// AC-1, AC-3, and AC-12: what the types catch. Each `@ts-expect-error` is paired
// with a run time check, so this file passes under both `bun check` and `bun test`.

import { describe, expect, test } from "bun:test";
import { createApp } from "../core/index.ts";
import { defineModule } from "../core/index.ts";
import type { RequestScope, ScopeOpener, ScopeToken } from "../http/index.ts";
import {
  createContainer,
  scopeMetadataToken,
  token,
  type BuiltContainer,
  type Token,
} from "./index.ts";

interface Store {
  readonly label: string;
}
const StoreToken = token<Store>()("employees");
const Counter = token<number>()("counter");
const Clock = token<() => number>()("clock");

const employee = defineModule({
  name: "employee",
  setup({ employees }: { employees: Store }) {
    void employees.label;
    return {};
  },
});

describe("tokens and provide (AC-1)", () => {
  test("a token carries its name as a literal type", () => {
    const name: "employees" = StoreToken.name;
    expect(name).toBe("employees");
  });

  test("provide is typed from the bindings and satisfies createApp", async () => {
    const built = await createContainer()
      .singleton(StoreToken, { make: () => ({ label: "memory", extra: 1 }) })
      .transient(Counter, { make: () => 1 })
      .build();
    const store: Store = built.provide.employees;
    const count: number = built.provide.counter();
    expect([store.label, count]).toEqual(["memory", 1]);
    expect(() => createApp({ modules: [employee], provide: built.provide })).not.toThrow();
  });

  test("a missing key is still a compile error", async () => {
    const built = await createContainer()
      .transient(Counter, { make: () => 1 })
      .build();
    // @ts-expect-error: provide lacks "employees".
    expect(() => createApp({ modules: [employee], provide: built.provide })).toThrow(
      `Module "employee" needs "employees"`,
    );
  });

  test("a scoped token never appears in provide", async () => {
    const built = await createContainer()
      .scoped(Counter, { make: () => 1 })
      .build();
    // @ts-expect-error: scoped tokens are not in provide.
    expect(built.provide.counter).toBeUndefined();
  });
});

describe("needs and make (AC-1, AC-3)", () => {
  test("make receives the needs in order, typed", async () => {
    const built = await createContainer()
      .transient(Clock, { make: () => () => 7 })
      .singleton(Counter, { needs: [Clock], make: (clock) => clock() })
      .build();
    expect(built.provide.counter).toBe(7);
  });

  test("a wrong make argument type is a type error", async () => {
    const builder = createContainer()
      .transient(Clock, { make: () => () => 7 })
      // @ts-expect-error: clock is a function, not a string.
      .singleton(Counter, { needs: [Clock], make: (clock: string) => clock.length });
    await expect(builder.build()).resolves.toBeDefined();
  });

  test("a make result that does not match the contract is a type error", () => {
    // @ts-expect-error: a string is not a number.
    expect(() => createContainer().singleton(Counter, { make: () => "one" })).not.toThrow();
  });
});

/** Sometimes a promise: a union return a scoped factory must not accept. */
const flip = (n: number): object | Promise<object> => (n > 0 ? {} : Promise.resolve({}));

describe("sync outside singletons (AC-12)", () => {
  test("an async scoped factory is a type error and throws async at run time", async () => {
    const built = await createContainer()
      // @ts-expect-error: a scoped factory may not return a promise.
      .scoped(Counter, { make: async () => 1 })
      .build();
    expect(() => built.scope().get(Counter)).toThrow(
      `Scoped "counter" returned a promise. Only singleton factories may be async.`,
    );
  });

  test("an async transient factory is a type error and throws async at run time", async () => {
    const Any = token<object>()("any");
    const built = await createContainer()
      // @ts-expect-error: a transient factory may not return a promise, even for an object token.
      .transient(Any, { make: async () => ({}) })
      .build();
    expect(() => built.provide.any()).toThrow(
      `Transient "any" returned a promise. Only singleton factories may be async.`,
    );
  });

  test("a factory that may return a promise is a type error too", async () => {
    const Any = token<object>()("maybe");
    const built = await createContainer()
      // @ts-expect-error: a union with a promise is still a promise for a scoped factory.
      .scoped(Any, { make: () => flip(0) })
      .build();
    expect(() => built.scope().get(Any)).toThrow(
      `Scoped "maybe" returned a promise. Only singleton factories may be async.`,
    );
  });

  test("a promise typed token is caught only at run time", async () => {
    const Later = token<Promise<number>>()("later");
    const built = await createContainer()
      .transient(Later, { make: () => Promise.resolve(1) })
      .build();
    expect(() => built.provide.later()).toThrow(`Transient "later" returned a promise.`);
  });

  test("a make with a parameter but no needs is a type error", async () => {
    const built = await createContainer()
      // @ts-expect-error: with no needs, make takes no parameter.
      .singleton(Counter, { make: (x: number) => x })
      .build();
    expect(built.provide.counter).toBeUndefined();
  });

  test("an async singleton factory is fine", async () => {
    const built = await createContainer()
      .singleton(Counter, { make: async () => 3 })
      .build();
    expect(built.provide.counter).toBe(3);
  });
});

describe("the http seam", () => {
  test("BuiltContainer is a ScopeOpener and Token is a ScopeToken", async () => {
    const built: BuiltContainer<object> = await createContainer().build();
    const opener: ScopeOpener = built;
    const scope: RequestScope = opener.scope({ requestId: "1" });
    const asScopeToken: ScopeToken<Readonly<Record<string, unknown>>> = scopeMetadataToken;
    const back: Token<number> = token<number>()("n");
    const seam: ScopeToken<number> = back;
    void seam;
    expect(scope.get(asScopeToken)).toEqual({ requestId: "1" });
  });
});
