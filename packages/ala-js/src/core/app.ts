// createApp (spec 0004, "Modules and the app"). It calls each module's setup
// once, in list order, with a guarded view of `provide`, collects the routes
// into one kernel, and returns an independent app.

import { createKernel, type HttpApp, type Route, type ScopeOpener } from "../http/index.ts";
import type { Logger } from "../logging/index.ts";
import { guardView } from "./guard.ts";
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
  /**
   * Opens one scope per matched request, such as a built container from `ala-js/container`.
   * `app.stop()` calls its `stop()` after the module stop hooks.
   */
  readonly scopes?: ScopeOpener | undefined;
  /** The metadata of each request's scope. Defaults to `{ requestId: crypto.randomUUID() }`. */
  readonly scopeMetadata?: ((request: Request) => Record<string, unknown>) | undefined;
  /**
   * Receives the kernel's unexpected errors (spec 0007). Without one they go to console.error.
   * `createApp` does not close it; whoever created it does.
   */
  readonly logger?: Logger | undefined;
} & ({} extends ModuleNeeds<Modules>
  ? { readonly provide?: Readonly<Record<string, unknown>> | undefined }
  : { readonly provide: ModuleNeeds<Modules> & Readonly<Record<string, unknown>> });

/** An app: the fetch that serves every module's routes, plus a graceful stop. */
export interface App extends HttpApp {
  /** Runs the modules' stop hooks in reverse order, then stops `scopes`. Safe to call twice. */
  stop(): Promise<void>;
  /** The logger the app was given, if any. */
  readonly logger?: Logger | undefined;
  /** True when `stop()` records its own failures and closes the logger (a booted app). */
  readonly ownsLogger?: boolean | undefined;
  /** The label of the stop step now running, or undefined when none is. */
  readonly stopStep?: string | undefined;
}

/** Who builds the app, so a missing module key names the right source. Internal. */
export type AppCaller = "createApp" | "bootApp";

const MISSING_SOURCE: Record<AppCaller, string> = {
  createApp: "createApp was given no such key in provide",
  bootApp: "bootApp has no such key from provide or a provider",
};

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
  return buildApp(options as CreateAppOptions<readonly Module<never>[]>, "createApp");
}

/** The body of `createApp`. `bootApp` calls it with its own caller label. Internal. */
export function buildApp(
  options: CreateAppOptions<readonly Module<never>[]>,
  caller: AppCaller,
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
  const stops: { label: string; run: () => void | Promise<void> }[] = [];
  for (const module of modules) {
    const { view, release } = guardView(
      provide,
      (key) => `Module "${module.name}" needs "${key}", but ${MISSING_SOURCE[caller]}.`,
    );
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
    if (result.stop !== undefined)
      stops.push({ label: `module "${module.name}"`, run: result.stop });
  }

  const { scopes, logger } = options;
  const kernel = createKernel(routes, {
    scopes,
    scopeMetadata: options.scopeMetadata,
    logger,
  });
  let stopping: Promise<void> | undefined;
  let stopStep: string | undefined;

  const runStops = async () => {
    const failures: unknown[] = [];
    for (const stop of stops.toReversed()) {
      stopStep = stop.label;
      try {
        await stop.run();
      } catch (error) {
        failures.push(error);
      }
    }
    if (scopes?.stop !== undefined) {
      stopStep = "scopes";
      try {
        await scopes.stop();
      } catch (error) {
        failures.push(...(error instanceof AggregateError ? error.errors : [error]));
      }
    }
    stopStep = undefined;
    if (failures.length > 0) {
      throw new AggregateError(failures, `${failures.length} stop hook(s) failed.`);
    }
  };

  return {
    fetch: (request) => kernel.fetch(request),
    logger,
    get stopStep() {
      return stopStep;
    },
    stop() {
      stopping ??= runStops();
      return stopping;
    },
  };
}
