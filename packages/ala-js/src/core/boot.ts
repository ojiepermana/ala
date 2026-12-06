// bootApp (spec 0008). It runs providers in list order to fill the record that
// createApp receives, cleans up when any step fails, and returns an app whose
// stop runs the modules, then the providers in reverse, then closes the logger.

import type { ScopeOpener } from "../http/index.ts";
import type { Logger } from "../logging/index.ts";
import { isPlainObject } from "../support/index.ts";
import { buildApp, type App } from "./app.ts";
import { guardView } from "./guard.ts";
import type { Module } from "./module.ts";
import type { Provider, ProviderSetupResult } from "./provider.ts";

/** The needs of one provider or module. Erased needs (`never`) count as needing nothing. */
type NeedsOf<P> = P extends { readonly setup: (needs: infer Needs) => unknown }
  ? [Needs] extends [never]
    ? {}
    : Needs
  : {};

/** What one provider adds, read from `setup`'s return type after unwrapping a promise. */
type AddsOf<P> = P extends { readonly setup: (needs: never) => infer Result }
  ? Awaited<Result> extends { readonly provide?: infer Adds }
    ? Exclude<Adds, undefined> extends infer Defined extends object
      ? Defined
      : {}
    : {}
  : {};

type NameOf<P> = P extends { readonly name: infer Name extends string } ? Name : string;

/** The name of the first provider in `Rest` that adds `Key`, or `never`. */
type AdderOf<Rest, Key> = Rest extends readonly [infer First, ...infer Tail]
  ? Key extends keyof AddsOf<First>
    ? NameOf<First>
    : AdderOf<Tail, Key>
  : never;

/** The keys every provider in the list adds. */
type AllAdds<Providers> = Providers extends readonly [infer First, ...infer Tail]
  ? keyof AddsOf<First> | AllAdds<Tail>
  : never;

/**
 * What one provider needs from `provide`: its keys no earlier provider added. A key the provider
 * adds itself, or that only a later provider adds, is typed as a message no real value satisfies,
 * because boot always rejects it.
 */
type StepNeeds<Self, Needs, Added, Rest> = {
  [Key in Exclude<keyof Needs, Added>]: Key extends keyof AddsOf<Self>
    ? `needed and added by provider "${NameOf<Self>}", a provider cannot add what it needs`
    : [AdderOf<Rest, Key>] extends [never]
      ? Needs[Key]
      : `added later by provider "${AdderOf<Rest, Key>}", reorder the providers`;
};

type ProviderNeeds<Providers, Added> = Providers extends readonly [infer First, ...infer Tail]
  ? StepNeeds<First, NeedsOf<First>, Added, Tail> & ProviderNeeds<Tail, Added | keyof AddsOf<First>>
  : // oxlint-disable-next-line typescript/no-empty-object-type -- the empty needs record.
    {};

/**
 * What the modules need that no provider adds, one module at a time. Not `Omit` over
 * `ModuleNeeds`: the key list of `NoInfer<Needs> & {}` stays unresolved.
 */
type ModuleRest<Modules, Excluded> = Modules extends readonly [infer First, ...infer Tail]
  ? { [Key in Exclude<keyof NeedsOf<First>, Excluded>]: NeedsOf<First>[Key] } & ModuleRest<
      Tail,
      Excluded
    >
  : // oxlint-disable-next-line typescript/no-empty-object-type -- the empty needs record.
    {};

/**
 * The type of `bootApp`'s `provide`: for each provider in order, the keys it needs that no
 * earlier provider adds, plus the keys the modules need that no provider adds, minus `logger`.
 * A key that only a later provider adds is typed as a message, which no real value satisfies.
 * A list that is not a tuple contributes nothing.
 */
export type BootNeeds<
  Providers extends readonly unknown[],
  Modules extends readonly unknown[],
> = ProviderNeeds<Providers, "logger"> & ModuleRest<Modules, AllAdds<Providers> | "logger">;

/** The options of `bootApp`. `provide` may hold extra keys, and may be left out when nothing is needed. */
export type BootAppOptions<
  Providers extends readonly Provider<never, object>[],
  Modules extends readonly Module<never>[],
> = {
  readonly providers: Providers;
  readonly modules: Modules;
  /** Required. Added to the record as `logger`. `app.stop()` closes it last. */
  readonly logger: Logger;
  /** As in `createApp`. Needs a provider that returns `scopes`. */
  readonly scopeMetadata?: ((request: Request) => Record<string, unknown>) | undefined;
} & ({} extends BootNeeds<Providers, Modules>
  ? { readonly provide?: Readonly<Record<string, unknown>> | undefined }
  : { readonly provide: BootNeeds<Providers, Modules> & Readonly<Record<string, unknown>> });

interface StopEntry {
  readonly label: string;
  readonly run: () => void | Promise<void>;
}

/** An `AggregateError` is flattened one level; anything else is one failure. */
function flatten(error: unknown): unknown[] {
  return error instanceof AggregateError ? (error.errors as unknown[]) : [error];
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Builds an app from providers and modules. Each provider's `setup` runs once, in list order, and
 * sees the `provide` keys, `logger`, and what earlier providers added. On any boot error the stop
 * hooks collected so far run in reverse, the logger stays open, and the promise rejects.
 * Opens no port and reads no environment variable.
 */
export async function bootApp<
  const Providers extends readonly Provider<never, object>[],
  const Modules extends readonly Module<never>[],
>(options: BootAppOptions<Providers, Modules>): Promise<App> {
  // The needs types are erased here; the guard views check them again at run time.
  const providers = options.providers as unknown as readonly Provider<object, object>[];
  const { logger } = options;

  const names = new Set<string>();
  for (const provider of providers) {
    if (names.has(provider.name)) throw new Error(`Two providers are named "${provider.name}".`);
    names.add(provider.name);
  }

  const record: Record<string, unknown> = {};
  const sources = new Map<string, string>();
  const provide: Readonly<Record<string, unknown>> = options.provide ?? {};
  for (const key of Object.keys(provide)) {
    if (key === "logger") {
      throw new Error(`provide adds "logger", but the logger option already added it.`);
    }
    record[key] = provide[key];
    sources.set(key, "provide");
  }
  record.logger = logger;
  sources.set("logger", "the logger option");

  const stops: StopEntry[] = [];
  let inner: App;
  try {
    let opener: { readonly name: string; readonly scopes: ScopeOpener } | undefined;
    for (const provider of providers) {
      const { name } = provider;
      const guard = guardView(
        record,
        (key) =>
          `Provider "${name}" needs "${key}", but neither provide nor an earlier provider adds it.`,
      );
      let result: unknown;
      try {
        result = await provider.setup(guard.view);
      } catch (cause) {
        if (guard.threw(cause)) throw cause;
        throw new Error(`Provider "${name}" failed during setup: ${messageOf(cause)}`, { cause });
      } finally {
        guard.release();
      }

      if (!isPlainObject(result)) {
        throw new Error(
          `Provider "${name}" returned nothing usable from setup. Return an object, such as {}.`,
        );
      }
      const { stop, provide: adds, scopes } = result as ProviderSetupResult<object>;
      // Pushed before the other checks, so cleanup runs the hook of an invalid result too.
      if (typeof stop === "function") stops.push({ label: `provider "${name}"`, run: stop });
      else if (stop !== undefined) {
        throw new Error(`Provider "${name}" returned a stop that is not a function.`);
      }

      if (adds !== undefined) {
        if (!isPlainObject(adds)) {
          throw new Error(`Provider "${name}" returned a provide that is not a plain object.`);
        }
        for (const key of Object.keys(adds)) {
          const source = sources.get(key);
          if (source !== undefined) {
            throw new Error(`Provider "${name}" adds "${key}", but ${source} already added it.`);
          }
          record[key] = adds[key];
          sources.set(key, `provider "${name}"`);
        }
      }

      if (scopes !== undefined) {
        if (typeof (scopes as { scope?: unknown } | null)?.scope !== "function") {
          throw new Error(`Provider "${name}" returned scopes without a scope function.`);
        }
        if (opener !== undefined) {
          throw new Error(
            `Provider "${name}" returns scopes, but provider "${opener.name}" already did. ` +
              "An app has one scope opener.",
          );
        }
        opener = { name, scopes };
      }
    }

    if (opener === undefined && options.scopeMetadata !== undefined) {
      throw new Error("bootApp was given scopeMetadata, but no provider returns scopes.");
    }
    const opened = opener?.scopes;
    inner = buildApp(
      {
        modules: options.modules,
        provide: record,
        // No stop here: only the provider's own hook stops the scope opener.
        scopes: opened === undefined ? undefined : { scope: (metadata) => opened.scope(metadata) },
        scopeMetadata: options.scopeMetadata,
        logger,
      },
      "bootApp",
    );
  } catch (bootError) {
    const failures: unknown[] = [];
    for (const entry of stops.toReversed()) {
      try {
        await entry.run();
      } catch (error) {
        failures.push(...flatten(error));
      }
    }
    if (failures.length === 0) throw bootError;
    throw new AggregateError(
      [bootError, ...failures],
      `${messageOf(bootError)} Cleanup failed too.`,
      {
        cause: bootError,
      },
    );
  }

  let stopping: Promise<void> | undefined;
  /** The label of the running step; `inner` while the inner app's stop runs. */
  let step: string | undefined;
  let innerRunning = false;

  const runStop = async () => {
    const failures: { readonly step: string; readonly error: unknown }[] = [];
    innerRunning = true;
    try {
      await inner.stop();
    } catch (error) {
      // The inner app wraps each module hook failure as it is (spec 0005), and its scopes carry no
      // stop here, so flattening each one again gives module hooks the same one level as providers.
      for (const hookFailure of flatten(error)) {
        for (const failure of flatten(hookFailure))
          failures.push({ step: "modules", error: failure });
      }
    } finally {
      innerRunning = false;
    }
    for (const entry of stops.toReversed()) {
      step = entry.label;
      try {
        await entry.run();
      } catch (error) {
        for (const failure of flatten(error)) failures.push({ step: entry.label, error: failure });
      }
    }
    step = undefined;
    for (const failure of failures) logger.error("Stop step failed.", failure);
    step = "logger";
    let closeFailures: unknown[] = [];
    try {
      await logger.close();
    } catch (error) {
      closeFailures = flatten(error);
    }
    step = undefined;
    const all = [...failures.map((failure) => failure.error), ...closeFailures];
    if (all.length > 0) throw new AggregateError(all, `${all.length} stop step(s) failed.`);
  };

  return {
    fetch: (request) => inner.fetch(request),
    logger,
    ownsLogger: true,
    get stopStep() {
      return innerRunning ? inner.stopStep : step;
    },
    stop() {
      stopping ??= runStop();
      return stopping;
    },
  };
}
