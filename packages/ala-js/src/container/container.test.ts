// The container's run time behavior (spec 0005, AC-2 to AC-8).

import { describe, expect, mock, test } from "bun:test";
import {
  ContainerError,
  createContainer,
  scopeMetadata,
  scopeMetadataToken,
  token,
  type Token,
} from "./index.ts";

const A = token<string>()("a");
const B = token<string>()("b");
const C = token<string>()("c");
const D = token<string>()("d");

/** Rejects with a ContainerError of this code and exact message. */
async function rejectsWith(promise: Promise<unknown>, code: string, message: string) {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ContainerError);
  expect((error as ContainerError).code).toBe(code as ContainerError["code"]);
  expect((error as Error).message).toBe(message);
}

function throwsWith(fn: () => unknown, code: string, message: string) {
  let error: unknown;
  try {
    fn();
  } catch (reason) {
    error = reason;
  }
  expect(error).toBeInstanceOf(ContainerError);
  expect((error as ContainerError).code).toBe(code as ContainerError["code"]);
  expect((error as Error).message).toBe(message);
}

describe("token (AC-5)", () => {
  test.each(["mailer", "auditLog", "s3", "x"])("accepts %p", (name) => {
    expect(token<number>()(name).name).toBe(name);
  });

  test.each(["", "Mailer", "audit-log", "audit_log", "1st", "then", "toJSON", "über"])(
    "rejects %p",
    (name) => {
      throwsWith(
        () => token<number>()(name),
        "name",
        `Token name "${name}" is not allowed. Use a camelCase name such as "mailer"; "then" and "toJSON" are reserved.`,
      );
    },
  );

  test("a token is frozen, and its identity is the object", () => {
    const first = token<number>()("n");
    expect(Object.isFrozen(first)).toBe(true);
    expect(first).not.toBe(token<number>()("n"));
  });
});

describe("singleton (AC-2)", () => {
  test("each factory runs once per build, at build time, after its needs", async () => {
    const calls: string[] = [];
    const builder = createContainer()
      .singleton(A, { needs: [C], make: (c) => (calls.push("a"), `a(${c})`) })
      .singleton(B, { make: () => (calls.push("b"), "b") })
      .singleton(C, { make: () => (calls.push("c"), "c") });
    const built = await builder.build();
    expect(calls).toEqual(["c", "a", "b"]);
    expect(built.provide).toEqual({ a: "a(c)", b: "b", c: "c" });
    expect(Object.isFrozen(built.provide)).toBe(true);
    built.scope().get(A);
    expect(calls).toEqual(["c", "a", "b"]);
  });

  test("an async factory is awaited before the next one starts", async () => {
    const calls: string[] = [];
    const built = await createContainer()
      .singleton(A, {
        make: async () => {
          calls.push("a start");
          await Bun.sleep(5);
          calls.push("a end");
          return "a";
        },
      })
      .singleton(B, { needs: [A], make: (a) => (calls.push("b"), `${a}b`) })
      .build();
    expect(calls).toEqual(["a start", "a end", "b"]);
    expect(built.provide.b).toBe("ab");
  });

  test("two builds give two independent sets of values", async () => {
    const Box = token<{ n: number }>()("box");
    const builder = createContainer().singleton(Box, { make: () => ({ n: 0 }) });
    const first = await builder.build();
    const second = await builder.build();
    expect(first.provide.box).not.toBe(second.provide.box);
  });

  test("a bind after build() was called affects only later builds", async () => {
    const builder = createContainer().singleton(A, { make: () => "a" });
    const pending = builder.build();
    const wider = builder.singleton(B, { make: () => "b" });
    expect(Object.keys((await pending).provide)).toEqual(["a"]);
    expect(Object.keys((await wider.build()).provide)).toEqual(["a", "b"]);
  });
});

describe("transient (AC-3)", () => {
  test("provide holds a function, and every call is fresh", async () => {
    const Box = token<{ n: number }>()("box");
    let n = 0;
    const built = await createContainer()
      .transient(Box, { make: () => ({ n: ++n }) })
      .build();
    expect(typeof built.provide.box).toBe("function");
    expect(built.provide.box()).toEqual({ n: 1 });
    expect(built.provide.box()).toEqual({ n: 2 });
  });

  test("a factory that needs a transient gets its own fresh value", async () => {
    let n = 0;
    const Id = token<number>()("id");
    const built = await createContainer()
      .transient(Id, { make: () => ++n })
      .singleton(A, { needs: [Id], make: (id) => `a${id}` })
      .singleton(B, { needs: [Id, Id], make: (x, y) => `b${x}${y}` })
      .build();
    expect(built.provide).toMatchObject({ a: "a1", b: "b23" });
    expect(built.scope().get(Id)).toBe(4);
  });

  test("a need on a transient is followed into the transient's needs", async () => {
    const calls: string[] = [];
    const T = token<string>()("t");
    await createContainer()
      .singleton(A, { needs: [T], make: (t) => (calls.push("a"), t) })
      .transient(T, { needs: [B], make: (b) => (calls.push("t"), b) })
      .singleton(B, { make: () => (calls.push("b"), "b") })
      .build();
    expect(calls).toEqual(["b", "t", "a"]);
  });
});

describe("scoped (AC-4)", () => {
  test("created on first use, cached in its scope, fresh in another", async () => {
    const Box = token<{ n: number }>()("box");
    const make = mock(() => ({ n: 1 }));
    const built = await createContainer().scoped(Box, { make }).build();
    const first = built.scope();
    expect(make).not.toHaveBeenCalled();
    expect(first.get(Box)).toBe(first.get(Box));
    const second = built.scope();
    expect(second.get(Box)).not.toBe(first.get(Box));
    expect(make).toHaveBeenCalledTimes(2);
    expect(Object.keys(built.provide)).toEqual([]);
  });

  test("a scoped factory receives singletons, transients, scoped values, and the metadata", async () => {
    const Inner = token<string>()("inner");
    const Outer = token<string>()("outer");
    const built = await createContainer()
      .singleton(A, { make: () => "a" })
      .transient(B, { make: () => "b" })
      .scoped(Inner, { needs: [scopeMetadataToken], make: (m) => String(m.user) })
      .scoped(Outer, { needs: [A, B, Inner], make: (a, b, inner) => `${a}${b}${inner}` })
      .build();
    expect(built.scope({ user: "sam" }).get(Outer)).toBe("absam");
  });

  test("get() of the metadata token returns the scope's frozen metadata", async () => {
    const built = await createContainer().build();
    const scope = built.scope({ id: 1 });
    expect(scope.get(scopeMetadataToken)).toBe(scope.metadata);
    expect(built.scope().metadata).toEqual({});
  });

  test("get() of an unbound token throws unbound", async () => {
    const built = await createContainer().build();
    throwsWith(() => built.scope().get(A), "unbound", `No binding for token "a".`);
  });

  test("a scoped factory error is thrown as is, and nothing is cached", async () => {
    const failure = new Error("boom");
    let fail = true;
    const built = await createContainer()
      .scoped(A, {
        make: () => {
          if (fail) throw failure;
          return "a";
        },
      })
      .build();
    const scope = built.scope();
    expect(() => scope.get(A)).toThrow(failure);
    fail = false;
    expect(scope.get(A)).toBe("a");
  });
});

describe("the graph check (AC-5)", () => {
  test("bind calls reject a token bound twice and two tokens with one name", () => {
    const builder = createContainer().singleton(A, { make: () => "a" });
    throwsWith(
      () => builder.scoped(A, { make: () => "a" }),
      "duplicate",
      `Token "a" is already bound. Use override() to replace a binding.`,
    );
    throwsWith(
      () => builder.transient(token<string>()("a"), { make: () => "a" }),
      "duplicate",
      `Two different tokens are named "a".`,
    );
  });

  test("scopeMetadataToken, or a token with its name, cannot be bound or overridden", () => {
    const reserved = `Token "scopeMetadata" is built in and cannot be bound or overridden.`;
    const builder = createContainer();
    throwsWith(
      () => builder.scoped(scopeMetadataToken, { make: () => ({}) }),
      "reserved",
      reserved,
    );
    const lookalike = token<object>()("scopeMetadata");
    throwsWith(() => builder.singleton(lookalike, { make: () => ({}) }), "reserved", reserved);
    throwsWith(
      () => builder.override(scopeMetadataToken, { make: () => ({}) }),
      "reserved",
      reserved,
    );
  });

  test("a transient with a dispose hook is rejected (plain JavaScript)", () => {
    const loose = createContainer() as unknown as {
      transient(token: Token<string>, binding: object): unknown;
    };
    throwsWith(
      () => loose.transient(A, { make: () => "a", dispose: () => {} }),
      "binding",
      `Transient "a" cannot have a dispose hook. The container does not track transient values.`,
    );
  });

  test("missing: a need with no binding, before any factory runs", async () => {
    const make = mock(() => "a");
    await rejectsWith(
      createContainer()
        .singleton(A, { needs: [B], make })
        .build(),
      "missing",
      `"a" needs "b", but no binding for "b" exists.`,
    );
    expect(make).not.toHaveBeenCalled();
  });

  test("cycle: a self need, two nodes, and three nodes name the full path", async () => {
    const make = mock((..._: unknown[]) => "x");
    await rejectsWith(
      createContainer()
        .singleton(A, { needs: [A], make })
        .build(),
      "cycle",
      "Circular dependency: a -> a.",
    );
    await rejectsWith(
      createContainer()
        .singleton(D, { make })
        .singleton(A, { needs: [B], make })
        .transient(B, { needs: [A], make })
        .build(),
      "cycle",
      "Circular dependency: a -> b -> a.",
    );
    await rejectsWith(
      createContainer()
        .scoped(A, { needs: [B], make })
        .scoped(B, { needs: [C], make })
        .scoped(C, { needs: [A], make })
        .build(),
      "cycle",
      "Circular dependency: a -> b -> c -> a.",
    );
    expect(make).not.toHaveBeenCalled();
  });

  test("lifetime: direct, through a transient, and through the metadata token", async () => {
    const make = mock((..._: unknown[]) => "x");
    const tail = "Only a scoped binding may need a scoped binding.";
    await rejectsWith(
      createContainer()
        .singleton(A, { needs: [C], make })
        .scoped(C, { make })
        .build(),
      "lifetime",
      `Singleton "a" reaches scoped "c" through a -> c. ${tail}`,
    );
    await rejectsWith(
      createContainer()
        .singleton(A, { needs: [B], make })
        .transient(B, { needs: [C], make })
        .scoped(C, { make })
        .build(),
      "lifetime",
      `Singleton "a" reaches scoped "c" through a -> b -> c. ${tail}`,
    );
    await rejectsWith(
      createContainer()
        .transient(B, { needs: [scopeMetadataToken], make })
        .build(),
      "lifetime",
      `Transient "b" reaches scoped "scopeMetadata" through b -> scopeMetadata. ${tail}`,
    );
    expect(make).not.toHaveBeenCalled();
  });

  test("the checks run in order: missing, then cycle, then lifetime", async () => {
    await rejectsWith(
      createContainer()
        .singleton(A, { needs: [A], make: () => "a" })
        .singleton(B, { needs: [D], make: () => "b" })
        .build(),
      "missing",
      `"b" needs "d", but no binding for "d" exists.`,
    );
    await rejectsWith(
      createContainer()
        .singleton(A, { needs: [C], make: () => "a" })
        .scoped(C, { make: () => "c" })
        .singleton(B, { needs: [B], make: () => "b" })
        .build(),
      "cycle",
      "Circular dependency: b -> b.",
    );
  });
});

describe("override (AC-6)", () => {
  test("replaces a singleton and a scoped binding, keeping lifetime and position", async () => {
    const calls: string[] = [];
    const built = await createContainer()
      .singleton(A, { needs: [C], make: (c) => (calls.push("a"), c) })
      .singleton(B, { make: () => (calls.push("b"), "b") })
      .singleton(C, { make: () => (calls.push("c"), "c") })
      .scoped(D, { make: () => "real" })
      .override(A, { make: () => (calls.push("fake a"), "fake") })
      .override(D, { make: () => "fake d" })
      .build();
    expect(calls).toEqual(["fake a", "b", "c"]);
    expect(Object.keys(built.provide)).toEqual(["a", "b", "c"]);
    expect(built.provide).toMatchObject({ a: "fake" });
    const scope = built.scope();
    expect(scope.get(D)).toBe(scope.get(D));
    expect(scope.get(D)).toBe("fake d");
  });

  test("overriding an unbound token throws unbound", () => {
    throwsWith(
      () => createContainer().override(A, { make: () => "a" }),
      "unbound",
      `No binding for token "a".`,
    );
  });

  test("a transient override with a dispose hook throws binding", () => {
    throwsWith(
      () =>
        createContainer()
          .transient(A, { make: () => "a" })
          .override(A, { make: () => "b", dispose: () => {} }),
      "binding",
      `Transient "a" cannot have a dispose hook. The container does not track transient values.`,
    );
  });

  test("the graph check runs on the overridden graph", async () => {
    await rejectsWith(
      createContainer()
        .singleton(A, { make: () => "a" })
        .scoped(C, { make: () => "c" })
        .override(A, { needs: [C], make: (c) => c })
        .build(),
      "lifetime",
      `Singleton "a" reaches scoped "c" through a -> c. Only a scoped binding may need a scoped binding.`,
    );
  });

  test("an async override of a scoped token is caught when it runs", async () => {
    const built = await createContainer()
      .scoped(A, { make: () => "a" })
      .override(A, { make: async () => "b" })
      .build();
    throwsWith(
      () => built.scope().get(A),
      "async",
      `Scoped "a" returned a promise. Only singleton factories may be async.`,
    );
  });
});

describe("lifecycle hooks (AC-7)", () => {
  test("A (needs C), B, C are created C, A, B and disposed B, A, C", async () => {
    const order: string[] = [];
    const hook = (name: string) => (value: string) => void order.push(`${name}:${value}`);
    const built = await createContainer()
      .singleton(A, { needs: [C], make: () => "1", dispose: hook("a") })
      .singleton(B, { make: () => "2", dispose: hook("b") })
      .singleton(C, { make: () => "3", dispose: hook("c") })
      .build();
    await built.stop();
    expect(order).toEqual(["b:2", "a:1", "c:3"]);
  });

  test("an override of A keeps that dispose order", async () => {
    const order: string[] = [];
    const built = await createContainer()
      .singleton(A, { needs: [C], make: () => "a" })
      .singleton(B, { make: () => "b", dispose: () => void order.push("b") })
      .singleton(C, { make: () => "c", dispose: () => void order.push("c") })
      .override(A, { needs: [C], make: () => "fake", dispose: () => void order.push("a") })
      .build();
    await built.stop();
    expect(order).toEqual(["b", "a", "c"]);
  });

  test("stop() twice returns the same promise and runs hooks once", async () => {
    const dispose = mock(() => {});
    const built = await createContainer()
      .singleton(A, { make: () => "a", dispose })
      .build();
    const first = built.stop();
    expect(built.stop()).toBe(first);
    await first;
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  test("one failing dispose among three: the rest run, one AggregateError", async () => {
    const order: string[] = [];
    const failure = new Error("b failed");
    const built = await createContainer()
      .singleton(A, { make: () => "a", dispose: () => void order.push("a") })
      .singleton(B, {
        make: () => "b",
        dispose: () => {
          throw failure;
        },
      })
      .singleton(C, { make: () => "c", dispose: async () => void order.push("c") })
      .build();
    const error = await built.stop().catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(AggregateError);
    expect((error as AggregateError).message).toBe("1 dispose hook(s) failed.");
    expect((error as AggregateError).errors).toEqual([failure]);
    expect(order).toEqual(["c", "a"]);
  });

  test("a failing third factory disposes the first two in reverse", async () => {
    const order: string[] = [];
    const failure = new Error("c failed");
    const error = await createContainer()
      .singleton(A, { make: () => "a", dispose: () => void order.push("a") })
      .singleton(B, { make: () => "b", dispose: () => void order.push("b") })
      .singleton(C, {
        make: (): string => {
          throw failure;
        },
        dispose: () => void order.push("c"),
      })
      .build()
      .catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ContainerError);
    expect((error as ContainerError).code).toBe("build");
    expect((error as Error).message).toBe(`Building "c" failed.`);
    expect((error as Error).cause).toBe(failure);
    expect(order).toEqual(["b", "a"]);
  });

  test("a transient made for a singleton that fails names the singleton", async () => {
    const error = await createContainer()
      .transient(B, { make: async () => "b" } as never)
      .singleton(A, { needs: [B], make: (b) => b })
      .build()
      .catch((reason: unknown) => reason);
    expect((error as Error).message).toBe(`Building "a" failed.`);
    expect(((error as Error).cause as ContainerError).code).toBe("async");
  });

  test("when cleanup fails too, build() throws an AggregateError led by the build error", async () => {
    const cleanup = new Error("cleanup");
    const error = await createContainer()
      .singleton(A, {
        make: () => "a",
        dispose: () => {
          throw cleanup;
        },
      })
      .singleton(B, {
        make: (): string => {
          throw new Error("b");
        },
      })
      .build()
      .catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(AggregateError);
    expect((error as Error).message).toBe(`Building "b" failed, and cleanup failed too.`);
    const [first, second] = (error as AggregateError).errors;
    expect((first as ContainerError).code).toBe("build");
    expect(second).toBe(cleanup);
  });

  test("scope.dispose() disposes scoped values in reverse, in context, once", async () => {
    const seen: unknown[] = [];
    const built = await createContainer()
      .scoped(A, { make: () => "a", dispose: () => void seen.push(["a", scopeMetadata()]) })
      .scoped(B, { needs: [A], make: () => "b", dispose: () => void seen.push(["b"]) })
      .build();
    const scope = built.scope({ id: 7 });
    scope.get(B);
    const first = scope.dispose();
    expect(scope.dispose()).toBe(first);
    await first;
    expect(seen).toEqual([["b"], ["a", { id: 7 }]]);
  });

  test("a failing scoped dispose rejects with an AggregateError after the rest run", async () => {
    const order: string[] = [];
    const built = await createContainer()
      .scoped(A, { make: () => "a", dispose: () => void order.push("a") })
      .scoped(B, {
        make: () => "b",
        dispose: () => Promise.reject(new Error("b")),
      })
      .build();
    const scope = built.scope();
    scope.get(A);
    scope.get(B);
    const error = await scope.dispose().catch((reason: unknown) => reason);
    expect((error as AggregateError).message).toBe("1 dispose hook(s) failed.");
    expect(order).toEqual(["a"]);
  });

  test("transient values are never disposed", async () => {
    const built = await createContainer()
      .transient(A, { make: () => "a" })
      .build();
    built.provide.a();
    await expect(built.stop()).resolves.toBeUndefined();
  });

  test("after stop: provide functions, scope(), and get() throw stopped; dispose still runs", async () => {
    const dispose = mock(() => {});
    const built = await createContainer()
      .transient(A, { make: () => "a" })
      .scoped(B, { make: () => "b", dispose })
      .build();
    const scope = built.scope();
    scope.get(B);
    await built.stop();
    const stopped = "This container is stopped.";
    throwsWith(() => built.provide.a(), "stopped", stopped);
    throwsWith(() => built.scope(), "stopped", stopped);
    throwsWith(() => scope.get(B), "stopped", stopped);
    await scope.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  test("a disposed scope throws disposed on get() and run()", async () => {
    const built = await createContainer()
      .scoped(A, { make: () => "a" })
      .build();
    const scope = built.scope();
    await scope.dispose();
    throwsWith(() => scope.get(A), "disposed", "This scope is disposed.");
    throwsWith(() => scope.run(() => 1), "disposed", "This scope is disposed.");
  });
});

describe("request metadata (AC-8)", () => {
  test("run() carries a frozen copy across every await, and returns what fn returns", async () => {
    const built = await createContainer().build();
    const source = { requestId: "r1" };
    const scope = built.scope(source);
    source.requestId = "changed";
    const result = await scope.run(async () => {
      await Bun.sleep(1);
      await Promise.resolve();
      return scopeMetadata();
    });
    expect(result).toEqual({ requestId: "r1" });
    expect(result).toBe(scope.metadata);
  });

  test("outside any scope it is undefined", () => {
    expect(scopeMetadata()).toBeUndefined();
  });

  test("nested scopes see their own metadata, and the outer comes back", async () => {
    const built = await createContainer().build();
    const outer = built.scope({ level: "outer" });
    const inner = built.scope({ level: "inner" });
    const seen = await outer.run(async () => {
      const during = await inner.run(async () => scopeMetadata()?.level);
      return [during, scopeMetadata()?.level];
    });
    expect(seen).toEqual(["inner", "outer"]);
  });

  test("assigning to a field of the record throws", async () => {
    const built = await createContainer().build();
    built.scope({ id: 1 }).run(() => {
      const metadata = scopeMetadata() as Record<string, unknown>;
      expect(() => {
        metadata.id = 2;
      }).toThrow(TypeError);
    });
  });
});

// Gaps found by /test: rules from the spec text that had no test yet.
describe("rules the signatures do not show", () => {
  // bun test fails a test on any unhandled rejection, so this test fails if the
  // container drops the promise without attaching a catch first.
  test("a rejected promise from a scoped factory is not reported as unhandled (AC-12)", async () => {
    const built = await createContainer()
      .scoped(A, { make: () => "a" })
      .override(A, { make: () => Promise.reject(new Error("late")) })
      .build();
    expect(() => built.scope().get(A)).toThrow(`Scoped "a" returned a promise.`);
    await Bun.sleep(5);
  });

  test("a transient factory error from a provide function is thrown as is (AC-3)", async () => {
    const failure = new Error("transient failed");
    const built = await createContainer()
      .transient(A, {
        make: (): string => {
          throw failure;
        },
      })
      .build();
    expect(() => built.provide.a()).toThrow(failure);
  });

  test("scope.get() of a singleton returns the very instance in provide (AC-4)", async () => {
    const Box = token<{ n: number }>()("box");
    const built = await createContainer()
      .singleton(Box, { make: () => ({ n: 1 }) })
      .build();
    expect(built.scope().get(Box)).toBe(built.provide.box);
  });

  test("a singleton whose value is undefined is still made only once (AC-2)", async () => {
    const Nothing = token<undefined>()("nothing");
    const make = mock(() => undefined);
    const built = await createContainer()
      .singleton(Nothing, { make })
      .singleton(A, { needs: [Nothing], make: (value) => String(value) })
      .build();
    expect(make).toHaveBeenCalledTimes(1);
    expect(built.provide).toEqual({ nothing: undefined, a: "undefined" });
  });

  test("run() returns a synchronous result as is (AC-8)", async () => {
    const built = await createContainer().build();
    expect(built.scope({ id: 1 }).run(() => 42)).toBe(42);
  });

  test("async dispose hooks run one at a time, in reverse (AC-7)", async () => {
    const events: string[] = [];
    const slow = (name: string) => async () => {
      events.push(`${name} start`);
      await Bun.sleep(3);
      events.push(`${name} end`);
    };
    const built = await createContainer()
      .singleton(A, { make: () => "a", dispose: slow("a") })
      .singleton(B, { make: () => "b", dispose: slow("b") })
      .build();
    await built.stop();
    expect(events).toEqual(["b start", "b end", "a start", "a end"]);
  });

  test("a cycle reached from an unrelated binding names only the loop (AC-5)", async () => {
    await rejectsWith(
      createContainer()
        .singleton(D, { needs: [A], make: () => "d" })
        .singleton(A, { needs: [B], make: () => "a" })
        .singleton(B, { needs: [A], make: () => "b" })
        .build(),
      "cycle",
      "Circular dependency: a -> b -> a.",
    );
  });

  test("the lifetime check follows every branch of a diamond (AC-5)", async () => {
    // A needs X and Y. X reaches a shared singleton Z that is clean; Y reaches scoped C.
    const X = token<string>()("x");
    const Y = token<string>()("y");
    const Z = token<string>()("z");
    await rejectsWith(
      createContainer()
        .singleton(A, { needs: [X, Y], make: () => "a" })
        .singleton(X, { needs: [Z], make: () => "x" })
        .transient(Y, { needs: [Z, C], make: () => "y" })
        .singleton(Z, { make: () => "z" })
        .scoped(C, { make: () => "c" })
        .build(),
      "lifetime",
      `Singleton "a" reaches scoped "c" through a -> y -> c. Only a scoped binding may need a scoped binding.`,
    );
  });

  test("an override made after build() was called affects only later builds (AC-6)", async () => {
    const builder = createContainer().singleton(A, { make: () => "real" });
    const pending = builder.build();
    builder.override(A, { make: () => "fake" });
    expect((await pending).provide.a).toBe("real");
    expect((await builder.build()).provide.a).toBe("fake");
  });

  test("token() rejects a name that is not a string, in plain JavaScript (AC-5)", () => {
    const loose = token<number>() as unknown as (name: unknown) => unknown;
    throwsWith(
      () => loose(42),
      "name",
      `Token name "42" is not allowed. Use a camelCase name such as "mailer"; "then" and "toJSON" are reserved.`,
    );
  });
});
