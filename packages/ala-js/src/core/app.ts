// createApp (spec 0004, "Modules and the app"). It calls each module's setup
// once, in list order, with a guarded view of `provide`, collects the routes
// into one kernel, and returns an independent app.

import { createKernel, type HttpApp, type Route } from "../http/index.ts";
import type { Module, ModuleSetupResult } from "./module.ts";

/**
 * The needs of one module. A bare `Module` has erased needs (`never`), which the types cannot
 * check, so it counts as needing nothing here; the guard view still checks it at boot.
 */
type NeedsOf<M> = M extends { readonly setup: (needs: infer Needs) => unknown }
  ? [Needs] extends [never]
    ? {}
    : Needs
  : {};

/** The intersection of every module's needs. An empty or need free list gives `{}`. */
export type ModuleNeeds<Modules extends readonly unknown[]> = Modules extends readonly [
  infer First,
  ...infer Rest,
]
  ? NeedsOf<First> & ModuleNeeds<Rest>
  : // oxlint-disable-next-line typescript/no-empty-object-type -- the empty needs record.
    {};

/** The options of `createApp`. `provide` may hold extra keys, and may be left out when nothing is needed. */
export type CreateAppOptions<Modules extends readonly Module<never>[]> = {
  readonly modules: Modules;
} & ({} extends ModuleNeeds<Modules>
  ? { readonly provide?: Readonly<Record<string, unknown>> | undefined }
  : { readonly provide: ModuleNeeds<Modules> & Readonly<Record<string, unknown>> });

/** An app: the fetch that serves every module's routes, plus a graceful stop. */
export interface App extends HttpApp {
  /** Runs the modules' stop hooks in reverse order. Safe to call twice. */
  stop(): Promise<void>;
}

const UNGUARDED = new Set(["then", "toJSON"]);

/** A view of `provide` that turns a missing key into a clear boot error while `setup` runs. */
function guardView(moduleName: string, provide: object) {
  const copy = Object.freeze({ ...provide });
  let active = true;
  const view = new Proxy(copy, {
    get(target, key, receiver) {
      if (active && typeof key === "string" && !UNGUARDED.has(key) && !Object.hasOwn(target, key)) {
        throw new Error(
          `Module "${moduleName}" needs "${key}", but createApp was given no such key in provide.`,
        );
      }
      return Reflect.get(target, key, receiver) as unknown;
    },
  });
  return { view, release: () => (active = false) };
}

function isThenable(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

/** Builds an app from modules. Throws before returning on any boot error; opens no port. */
export function createApp<const Modules extends readonly Module<never>[]>(
  options: CreateAppOptions<Modules>,
): App {
  // The needs type is erased here; the guard view checks it again at run time.
  const modules = options.modules as unknown as readonly Module<object>[];
  const provide: object = options.provide ?? {};

  const names = new Set<string>();
  for (const module of modules) {
    if (names.has(module.name)) throw new Error(`Two modules are named "${module.name}".`);
    names.add(module.name);
  }

  const routes: Route[] = [];
  const stops: (() => void | Promise<void>)[] = [];
  for (const module of modules) {
    const { view, release } = guardView(module.name, provide);
    let result: ModuleSetupResult;
    try {
      result = module.setup(view);
    } finally {
      release();
    }
    if (isThenable(result)) {
      throw new Error(
        `Module "${module.name}" returned a promise from setup. Setup must be synchronous.`,
      );
    }
    routes.push(...(result.routes ?? []));
    if (result.stop !== undefined) stops.push(result.stop);
  }

  const kernel = createKernel(routes);
  let stopping: Promise<void> | undefined;

  const runStops = async () => {
    const failures: unknown[] = [];
    for (const stop of stops.toReversed()) {
      try {
        await stop();
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length > 0) {
      throw new AggregateError(failures, `${failures.length} module stop hook(s) failed.`);
    }
  };

  return {
    fetch: (request) => kernel.fetch(request),
    stop() {
      stopping ??= runStops();
      return stopping;
    },
  };
}
