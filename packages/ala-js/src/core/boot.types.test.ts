// AC-4 (spec 0008): a missing dependency of a provider or a module is a type
// error on `provide` under `bun check`. Each `@ts-expect-error` that also boots
// is paired with a runtime check of the message, so this file passes under both
// `bun check` and `bun test`. The type text of a key that a later provider adds
// is pinned with an exact type equality.

import { describe, expect, test } from "bun:test";
import { createLogger, type Logger } from "../logging/index.ts";
import { bootApp, type BootNeeds } from "./boot.ts";
import { defineModule, type Module } from "./module.ts";
import { defineProvider, type Provider } from "./provider.ts";

/** True only when A and B are the same type. */
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const is = <T extends true>(value: T) => value;

interface Db {
  query(sql: string): unknown;
}

const logger = createLogger({ sinks: [] });
const db: Db = { query: () => undefined };

const dbProvider = defineProvider({
  name: "db",
  setup: ({ url }: { url: string }) => ({ provide: { db: { query: () => url } as Db } }),
});

const asyncDb = defineProvider({
  name: "asyncDb",
  async setup() {
    return { provide: { db } };
  },
});

const repo = defineProvider({
  name: "repo",
  setup: ({ db: handle, logger: log }: { db: Db; logger: Logger }) => ({
    provide: { repo: { handle, log } },
  }),
});

const reader = defineModule({
  name: "reader",
  setup: ({ repo: value, logger: log }: { repo: object; logger: Logger }) => (
    void [value, log],
    {}
  ),
});

const cacheReader = defineModule({
  name: "cacheReader",
  setup: ({ cache }: { cache: Map<string, string> }) => (void cache, {}),
});

describe("BootNeeds (AC-4)", () => {
  test("a call that needs only logger compiles without provide", async () => {
    const app = await bootApp({ logger, providers: [asyncDb, repo], modules: [reader] });
    await app.stop();
  });

  test("a provider key the record lacks must be in provide", async () => {
    const app = await bootApp({
      logger,
      provide: { url: "postgres://" },
      providers: [dbProvider, repo],
      modules: [reader],
    });
    await app.stop();
    let failed: unknown;
    try {
      // @ts-expect-error: provide lacks "url".
      await bootApp({ logger, provide: {}, providers: [dbProvider], modules: [] });
    } catch (error) {
      failed = error;
    }
    expect((failed as Error).message).toBe(
      'Provider "db" needs "url", but neither provide nor an earlier provider adds it.',
    );
  });

  test("leaving provide out when a provider needs a key is an error", () => {
    // @ts-expect-error: provide is required, it must hold "url".
    void (() => bootApp({ logger, providers: [dbProvider], modules: [] }));
  });

  test("a module key no provider adds must be in provide", async () => {
    const cache = new Map<string, string>();
    const app = await bootApp({
      logger,
      provide: { cache },
      providers: [],
      modules: [cacheReader],
    });
    await app.stop();
    // @ts-expect-error: provide lacks "cache".
    void (() => bootApp({ logger, provide: {}, providers: [asyncDb], modules: [cacheReader] }));
  });

  test("a key added by a later provider asks you to reorder, not to provide it", () => {
    type Needs = BootNeeds<readonly [typeof repo, typeof asyncDb], readonly []>;
    is<Equal<Needs["db"], 'added later by provider "asyncDb", reorder the providers'>>(true);
    // @ts-expect-error: "db" is added later by provider "asyncDb".
    void (() => bootApp({ logger, providers: [repo, asyncDb], modules: [] }));
    // @ts-expect-error: a real value does not satisfy the message type either.
    void (() => bootApp({ logger, provide: { db }, providers: [repo, asyncDb], modules: [] }));
  });

  test("a key a provider needs and adds itself is a message, because boot always rejects it", async () => {
    const echo = defineProvider({
      name: "echo",
      setup: ({ url }: { url: string }) => ({ provide: { url } }),
    });
    type Needs = BootNeeds<readonly [typeof echo], readonly []>;
    is<
      Equal<
        Needs["url"],
        'needed and added by provider "echo", a provider cannot add what it needs'
      >
    >(true);
    const error = await bootApp({
      logger,
      // @ts-expect-error: a real value does not satisfy the message type.
      provide: { url: "postgres://x" },
      providers: [echo],
      modules: [],
    }).catch((caught: unknown) => caught);
    expect((error as Error).message).toBe(
      'Provider "echo" adds "url", but provide already added it.',
    );
  });

  test("logger is never required in provide", () => {
    type Needs = BootNeeds<readonly [typeof repo], readonly [typeof reader]>;
    is<Equal<"logger" extends keyof Needs ? true : false, false>>(true);
  });

  test("an async setup's adds are inferred like a synchronous one's", () => {
    type Needs = BootNeeds<readonly [typeof asyncDb, typeof repo], readonly [typeof reader]>;
    is<Equal<keyof Needs, never>>(true);
  });

  test("a bare Provider and a list that is not a tuple need nothing", () => {
    type Bare = BootNeeds<readonly [Provider], readonly [Module]>;
    is<Equal<keyof Bare, never>>(true);
    type Wide = BootNeeds<readonly Provider<{ x: 1 }>[], readonly Module<{ y: 1 }>[]>;
    is<Equal<keyof Wide, never>>(true);
  });

  test("provide may hold extra keys", async () => {
    const app = await bootApp({ logger, provide: { extra: 1 }, providers: [], modules: [] });
    await app.stop();
  });
});
