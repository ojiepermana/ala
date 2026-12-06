// bootApp at run time (spec 0008, AC-1 to AC-3 and AC-5 to AC-10). The types
// of `provide` (AC-4) are pinned in boot.types.test.ts.

import { describe, expect, test } from "bun:test";
import type { Route, ScopeOpener } from "../http/index.ts";
import { createLogger, type Logger } from "../logging/index.ts";
import { fakeLogSink } from "../testing/index.ts";
import { bootApp } from "./boot.ts";
import { defineModule } from "./module.ts";
import { defineProvider, type Provider } from "./provider.ts";

const silent = () => createLogger({ sinks: [] });

/** A provider that adds `adds`, records its setup and stop in `log`, and needs nothing. */
const tracked = (name: string, log: string[], adds: object = {}) =>
  defineProvider({
    name,
    setup: () => {
      log.push(`setup ${name}`);
      return { provide: adds, stop: () => void log.push(`stop ${name}`) };
    },
  });

const failure = async (promise: Promise<unknown>): Promise<unknown> => {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected the promise to reject");
};

describe("bootApp order and shape (AC-1, AC-2)", () => {
  test("defineProvider returns its argument", () => {
    const provider = { name: "p", setup: () => ({}) };
    expect(defineProvider(provider)).toBe(provider);
  });

  test("each setup runs once, in list order, and sees provide, logger, and earlier keys", async () => {
    const logger = silent();
    const seen: Record<string, unknown>[] = [];
    const first = defineProvider({
      name: "first",
      setup: ({ base }: { base: number }) => {
        seen.push({ base });
        return { provide: { db: `db${base}` } };
      },
    });
    const second = defineProvider({
      name: "second",
      setup: () => ({ provide: { mail: "smtp" } }),
    });
    const third = defineProvider({
      name: "third",
      setup: (needs: { db: string; mail: string; logger: Logger }) => {
        seen.push({ ...needs });
        expect(Object.isFrozen(needs)).toBe(true);
        return { provide: { orders: `${needs.db}+${needs.mail}` } };
      },
    });
    const route: Route = { method: "GET", path: "/", handler: () => "unused" };
    const shop = defineModule({
      name: "shop",
      setup: ({ orders, logger: log }: { orders: string; logger: Logger }) => ({
        routes: [{ ...route, handler: () => ({ orders, sameLogger: log === logger }) }],
      }),
    });
    const app = await bootApp({
      logger,
      provide: { base: 1 },
      providers: [first, second, third],
      modules: [shop],
    });
    expect(seen).toEqual([{ base: 1 }, { base: 1, logger, db: "db1", mail: "smtp" }]);
    const response = await app.fetch(new Request("http://ala.test/"));
    expect(await response.json()).toEqual({ orders: "db1+smtp", sameLogger: true });
  });

  test("an async setup is awaited before the next one starts", async () => {
    const log: string[] = [];
    const slow = defineProvider({
      name: "slow",
      async setup() {
        log.push("slow start");
        await Bun.sleep(20);
        log.push("slow end");
        return { provide: { a: 1 } };
      },
    });
    const next = defineProvider({
      name: "next",
      setup: ({ a }: { a: number }) => {
        log.push(`next ${a}`);
        return {};
      },
    });
    await bootApp({ logger: silent(), providers: [slow, next], modules: [] });
    expect(log).toEqual(["slow start", "slow end", "next 1"]);
  });

  test("an empty result is valid and unknown keys are ignored", async () => {
    const odd = { name: "odd", setup: () => ({ extra: true }) } as unknown as Provider;
    const app = await bootApp({ logger: silent(), providers: [odd], modules: [] });
    await app.stop();
  });

  test("each call builds an independent app (W6)", async () => {
    let count = 0;
    const counter = defineProvider({ name: "counter", setup: () => ({ provide: { n: ++count } }) });
    const reader = defineModule({
      name: "reader",
      setup: ({ n }: { n: number }) => ({
        routes: [{ method: "GET", path: "/", handler: () => n } satisfies Route],
      }),
    });
    const a = await bootApp({ logger: silent(), providers: [counter], modules: [reader] });
    const b = await bootApp({ logger: silent(), providers: [counter], modules: [reader] });
    expect(await (await a.fetch(new Request("http://ala.test/"))).json()).toBe(1);
    expect(await (await b.fetch(new Request("http://ala.test/"))).json()).toBe(2);
  });
});

describe("a missing dependency (AC-3)", () => {
  test("stops boot with the message, runs no later provider, and stops earlier ones", async () => {
    const log: string[] = [];
    const needy = { name: "needy", setup: ({ db }: { db: unknown }) => ({ provide: { db } }) };
    const error = await failure(
      bootApp({
        logger: silent(),
        providers: [tracked("a", log), needy as unknown as Provider, tracked("c", log)],
        modules: [],
      }),
    );
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe(
      'Provider "needy" needs "db", but neither provide nor an earlier provider adds it.',
    );
    expect((error as Error).cause).toBeUndefined();
    expect(log).toEqual(["setup a", "stop a"]);
  });

  test("the guard stays active after an await inside setup", async () => {
    const late = {
      name: "late",
      async setup(needs: { cache: unknown }) {
        await Bun.sleep(1);
        return { provide: { copy: needs.cache } };
      },
    } as unknown as Provider;
    const error = await failure(bootApp({ logger: silent(), providers: [late], modules: [] }));
    expect((error as Error).message).toBe(
      'Provider "late" needs "cache", but neither provide nor an earlier provider adds it.',
    );
  });

  test("a later provider's key is not visible to an earlier one", async () => {
    const early = { name: "early", setup: ({ db }: { db: unknown }) => ({ provide: { x: db } }) };
    const error = await failure(
      bootApp({
        logger: silent(),
        providers: [
          early as unknown as Provider,
          defineProvider({ name: "db", setup: () => ({ provide: { db: 1 } }) }),
        ],
        modules: [],
      }),
    );
    expect((error as Error).message).toContain('Provider "early" needs "db"');
  });

  test("then and toJSON are not guarded", async () => {
    const probe = defineProvider({
      name: "probe",
      setup: (needs: object) => {
        expect((needs as { then?: unknown }).then).toBeUndefined();
        expect(JSON.stringify(needs)).toContain("logger");
        return {};
      },
    });
    await bootApp({ logger: silent(), providers: [probe], modules: [] });
  });

  test("a module key no provider adds names bootApp in the message", async () => {
    const reader = defineModule({
      name: "reader",
      setup: ({ db }: { db: unknown }) => ({ exports: { db } }),
    });
    const error = await failure(
      bootApp({ logger: silent(), providers: [], modules: [reader] } as never),
    );
    expect((error as Error).message).toBe(
      'Module "reader" needs "db", but bootApp has no such key from provide or a provider.',
    );
  });
});

/** Boots with the given providers and options, and resolves to the rejection. */
const boot = (providers: readonly unknown[], extra: object = {}) =>
  failure(
    bootApp({
      logger: silent(),
      providers: providers as readonly Provider[],
      modules: [],
      ...extra,
    } as never),
  );

/** A provider whose setup returns `result` as is. */
const raw = (name: string, result: unknown) =>
  ({ name, setup: () => result }) as unknown as Provider;

describe("bad registrations (AC-5, the error table)", () => {
  test("two providers with one name, before any setup runs", async () => {
    const log: string[] = [];
    const error = await boot([tracked("x", log), tracked("x", log)]);
    expect((error as Error).message).toBe('Two providers are named "x".');
    expect(log).toEqual([]);
  });

  test("a provider that adds a key already present names its source", async () => {
    expect(
      ((await boot([raw("p", { provide: { db: 2 } })], { provide: { db: 1 } })) as Error).message,
    ).toBe('Provider "p" adds "db", but provide already added it.');
    expect(((await boot([raw("p", { provide: { logger: 2 } })])) as Error).message).toBe(
      'Provider "p" adds "logger", but the logger option already added it.',
    );
    expect(
      ((await boot([raw("a", { provide: { db: 1 } }), raw("b", { provide: { db: 2 } })])) as Error)
        .message,
    ).toBe('Provider "b" adds "db", but provider "a" already added it.');
  });

  test("provide with a logger key", async () => {
    expect(((await boot([], { provide: { logger: 1 } })) as Error).message).toBe(
      'provide adds "logger", but the logger option already added it.',
    );
  });

  test("a second provider that returns scopes", async () => {
    const opener: ScopeOpener = {
      scope: () => ({
        metadata: {},
        get: () => undefined as never,
        run: (fn) => fn(),
        dispose: async () => {},
      }),
    };
    expect(
      ((await boot([raw("a", { scopes: opener }), raw("b", { scopes: opener })])) as Error).message,
    ).toBe(
      'Provider "b" returns scopes, but provider "a" already did. An app has one scope opener.',
    );
  });

  test.each([undefined, null, 1, "x", [], () => ({}), new Date()])(
    "a setup that returns %p",
    async (result) => {
      expect(((await boot([raw("p", result)])) as Error).message).toBe(
        'Provider "p" returned nothing usable from setup. Return an object, such as {}.',
      );
    },
  );

  test.each([null, 1, [], new Map()])("a provide of %p", async (provide) => {
    expect(((await boot([raw("p", { provide })])) as Error).message).toBe(
      'Provider "p" returned a provide that is not a plain object.',
    );
  });

  test("a stop that is not a function", async () => {
    expect(((await boot([raw("p", { stop: "later" })])) as Error).message).toBe(
      'Provider "p" returned a stop that is not a function.',
    );
  });

  test.each([{}, null, { scope: 1 }])("a scopes of %p without a scope function", async (scopes) => {
    expect(((await boot([raw("p", { scopes })])) as Error).message).toBe(
      'Provider "p" returned scopes without a scope function.',
    );
  });

  test("scopeMetadata when no provider returns scopes", async () => {
    expect(((await boot([], { scopeMetadata: () => ({}) })) as Error).message).toBe(
      "bootApp was given scopeMetadata, but no provider returns scopes.",
    );
  });

  test("a setup that throws is wrapped with its cause", async () => {
    const cause = new Error("connection refused");
    const thrower = { name: "db", setup: () => Promise.reject(cause) } as unknown as Provider;
    const error = (await boot([thrower])) as Error;
    expect(error.message).toBe('Provider "db" failed during setup: connection refused');
    expect(error.cause).toBe(cause);
    const stringy = {
      name: "s",
      setup: () => {
        throw "plain text";
      },
    } as unknown as Provider;
    const second = (await boot([stringy])) as Error;
    expect(second.message).toBe('Provider "s" failed during setup: plain text');
    expect(second.cause).toBe("plain text");
  });
});

describe("a failed boot cleans up (AC-6)", () => {
  test("a rejecting third provider stops the first two in reverse; the logger stays open", async () => {
    const log: string[] = [];
    const sink = fakeLogSink();
    const failing = {
      name: "c",
      setup: async () => {
        throw new Error("no");
      },
    } as unknown as Provider;
    const error = await failure(
      bootApp({
        logger: createLogger({ sinks: [sink] }),
        providers: [tracked("a", log), tracked("b", log), failing],
        modules: [],
      }),
    );
    expect((error as Error).message).toBe('Provider "c" failed during setup: no');
    expect(log).toEqual(["setup a", "setup b", "stop b", "stop a"]);
    expect(sink.closed).toBe(0);
  });

  test("an invalid result that carries a stop still has that stop run", async () => {
    const log: string[] = [];
    const invalid = {
      name: "bad",
      setup: () => ({ provide: [], stop: () => void log.push("stop bad") }),
    } as unknown as Provider;
    const error = await failure(
      bootApp({ logger: silent(), providers: [tracked("a", log), invalid], modules: [] }),
    );
    expect((error as Error).message).toBe(
      'Provider "bad" returned a provide that is not a plain object.',
    );
    expect(log).toEqual(["setup a", "stop bad", "stop a"]);
  });

  test("a createApp error is rethrown unchanged after the hooks run in reverse", async () => {
    const log: string[] = [];
    const twin = defineModule({ name: "twin", setup: () => ({}) });
    const error = await failure(
      bootApp({
        logger: silent(),
        providers: [tracked("a", log), tracked("b", log)],
        modules: [twin, twin],
      }),
    );
    expect((error as Error).message).toBe('Two modules are named "twin".');
    expect(log).toEqual(["setup a", "setup b", "stop b", "stop a"]);
  });

  test("a failing cleanup hook gives an AggregateError led by the boot error, flattened once", async () => {
    const first = new Error("first stop");
    const inner = [new Error("x"), new Error("y")];
    const p1 = defineProvider({
      name: "p1",
      setup: () => ({
        stop: () => {
          throw first;
        },
      }),
    });
    const p2 = defineProvider({
      name: "p2",
      setup: () => ({ stop: () => Promise.reject(new AggregateError(inner, "two")) }),
    });
    const boom = {
      name: "boom",
      setup: () => {
        throw new Error("boom");
      },
    } as unknown as Provider;
    const error = await failure(
      bootApp({ logger: silent(), providers: [p1, p2, boom], modules: [] }),
    );
    expect(error).toBeInstanceOf(AggregateError);
    const aggregate = error as AggregateError;
    expect(aggregate.message).toBe('Provider "boom" failed during setup: boom Cleanup failed too.');
    expect((aggregate.errors[0] as Error).message).toBe(
      'Provider "boom" failed during setup: boom',
    );
    expect(aggregate.errors.slice(1)).toEqual([...inner, first]);
  });
});

describe("app.stop() (AC-8, AC-10)", () => {
  test("modules in reverse, then providers in reverse, then the logger, once", async () => {
    const log: string[] = [];
    const sink = fakeLogSink();
    const logger = createLogger({ sinks: [sink] });
    const mod = (name: string) =>
      defineModule({ name, setup: () => ({ stop: () => void log.push(`stop module ${name}`) }) });
    const app = await bootApp({
      logger,
      providers: [tracked("a", log), tracked("b", log), tracked("c", log)],
      modules: [mod("m1"), mod("m2")],
    });
    log.length = 0;
    const stopping = app.stop();
    expect(app.stop()).toBe(stopping);
    await stopping;
    expect(log).toEqual(["stop module m2", "stop module m1", "stop c", "stop b", "stop a"]);
    expect(sink.closed).toBe(1);
    await app.stop();
    expect(sink.closed).toBe(1);
  });

  test("every step runs past a failure, each failure is logged before the logger closes", async () => {
    const log: string[] = [];
    const sink = fakeLogSink();
    const moduleFailure = new Error("module failed");
    const providerFailures = [new Error("p1"), new Error("p2")];
    const app = await bootApp({
      logger: createLogger({ sinks: [sink] }),
      providers: [
        tracked("a", log),
        defineProvider({
          name: "b",
          setup: () => ({ stop: () => Promise.reject(new AggregateError(providerFailures, "b")) }),
        }),
      ],
      modules: [
        defineModule({
          name: "m",
          setup: () => ({
            stop: () => {
              throw moduleFailure;
            },
          }),
        }),
      ],
    });
    const error = await failure(app.stop());
    expect(error).toBeInstanceOf(AggregateError);
    expect((error as AggregateError).message).toBe("3 stop step(s) failed.");
    expect((error as AggregateError).errors).toEqual([moduleFailure, ...providerFailures]);
    expect(log).toContain("stop a");
    expect(sink.records.map((record) => [record.message, record.fields.step])).toEqual([
      ["Stop step failed.", "modules"],
      ["Stop step failed.", 'provider "b"'],
      ["Stop step failed.", 'provider "b"'],
    ]);
    expect(sink.closed).toBe(1);
  });

  test("a module hook's AggregateError is flattened one level, like a provider's", async () => {
    const sink = fakeLogSink();
    const inner = [new Error("m1"), new Error("m2")];
    const app = await bootApp({
      logger: createLogger({ sinks: [sink] }),
      providers: [],
      modules: [
        defineModule({
          name: "m",
          setup: () => ({ stop: () => Promise.reject(new AggregateError(inner, "m")) }),
        }),
      ],
    });
    const error = await failure(app.stop());
    expect((error as AggregateError).message).toBe("2 stop step(s) failed.");
    expect((error as AggregateError).errors).toEqual(inner);
    const logged = sink.records.map((record) => [
      record.fields.step,
      (record.fields.error as { message?: unknown } | undefined)?.message,
    ]);
    expect(logged).toEqual([
      ["modules", "m1"],
      ["modules", "m2"],
    ]);
  });

  test("a failing logger.close() is collected but not logged", async () => {
    const closeFailure = new Error("close failed");
    const base = createLogger({ sinks: [] });
    const logger: Logger = {
      ...base,
      child: base.child,
      close: () => Promise.reject(closeFailure),
    };
    const app = await bootApp({ logger, providers: [], modules: [] });
    const error = (await failure(app.stop())) as AggregateError;
    expect(error.errors).toEqual([closeFailure]);
  });

  test("stopStep names the step now running", async () => {
    const steps: (string | undefined)[] = [];
    let app: Awaited<ReturnType<typeof bootApp>> | undefined;
    const probe = () => void steps.push(app?.stopStep);
    app = await bootApp({
      logger: silent(),
      providers: [defineProvider({ name: "p", setup: () => ({ stop: probe }) })],
      modules: [defineModule({ name: "m", setup: () => ({ stop: probe }) })],
    });
    expect(app.stopStep).toBeUndefined();
    await app.stop();
    expect(steps).toEqual(['module "m"', 'provider "p"']);
    expect(app.stopStep).toBeUndefined();
  });

  test("the app exposes the logger and owns it; providers and modules read the same one", async () => {
    const logger = silent();
    let fromProvider: unknown;
    const app = await bootApp({
      logger,
      providers: [
        defineProvider({
          name: "p",
          setup: (needs: { logger: Logger }) => ((fromProvider = needs.logger), {}),
        }),
      ],
      modules: [],
    });
    expect(app.logger).toBe(logger);
    expect(app.ownsLogger).toBe(true);
    expect(fromProvider).toBe(logger);
  });
});

describe("scopes from a provider (AC-9)", () => {
  test("the kernel opens a scope per request, and only the provider's hook stops the opener", async () => {
    const log: string[] = [];
    const opener: ScopeOpener & { stop(): Promise<void> } = {
      scope: (metadata) => {
        log.push(`scope ${String(metadata.requestId)}`);
        return {
          metadata,
          get: () => "scoped" as never,
          run: (fn) => fn(),
          dispose: async () => void log.push("dispose"),
        };
      },
      stop: async () => void log.push("opener stop called directly"),
    };
    const app = await bootApp({
      logger: silent(),
      scopeMetadata: () => ({ requestId: "r1" }),
      providers: [
        defineProvider({
          name: "scopes",
          setup: () => ({ scopes: opener, stop: () => void log.push("stop scopes") }),
        }),
      ],
      modules: [
        defineModule({
          name: "m",
          setup: () => ({
            routes: [{ method: "GET", path: "/", handler: () => "ok" } satisfies Route],
          }),
        }),
      ],
    });
    expect((await app.fetch(new Request("http://ala.test/"))).status).toBe(200);
    await app.stop();
    expect(log).toEqual(["scope r1", "dispose", "stop scopes"]);
  });
});

describe("no side effects (AC-7)", () => {
  test("defineProvider runs no setup", () => {
    let ran = false;
    defineProvider({ name: "p", setup: () => ((ran = true), {}) });
    expect(ran).toBe(false);
  });
});
