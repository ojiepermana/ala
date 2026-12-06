// What build() returns (spec 0005): the singletons, the `provide` record, the
// scopes, and stop(). The module that runs factories and dispose hooks.

import { metadataStorage, scopeMetadataToken } from "./context.ts";
import { errors } from "./errors.ts";
import { checkGraph, type BindingRecord, type Bindings } from "./graph.ts";
import type { Token } from "./token.ts";

/** One unit of work, such as one request, with its own scoped values and read only metadata. */
export interface Scope {
  /** A frozen copy of the record the scope was opened with. */
  readonly metadata: Readonly<Record<string, unknown>>;
  /** A singleton's instance, a fresh transient value, or this scope's scoped value. */
  get<T>(token: Token<T>): T;
  /** Runs fn with this scope's metadata readable through scopeMetadata(). Returns what fn returns. */
  run<R>(fn: () => R): R;
  /** Runs the scoped values' dispose hooks in reverse creation order. Safe to call twice. */
  dispose(): Promise<void>;
}

/** A built container. `provide` goes to `createApp`; the container itself can be its `scopes`. */
export interface BuiltContainer<Provide extends object> {
  /** Singletons as values and transients as functions, keyed by token name. Frozen. */
  readonly provide: Readonly<Provide>;
  /** Opens a scope. The metadata defaults to `{}`. */
  scope(metadata?: Readonly<Record<string, unknown>>): Scope;
  /** Runs the singletons' dispose hooks in reverse creation order. Safe to call twice. */
  stop(): Promise<void>;
}

type Made = readonly [BindingRecord, unknown];

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    ((typeof value === "object" && value !== null) || typeof value === "function") &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

/** A transient or scoped value must not be a promise. The dropped promise gets a catch first. */
function sync(record: BindingRecord, value: unknown): unknown {
  if (isThenable(value)) {
    Promise.resolve(value).catch(() => {});
    throw errors.async(record.lifetime, record.token.name);
  }
  return value;
}

/** Runs the dispose hooks of `made` in reverse and returns the failures. */
async function disposeAll(made: readonly Made[]): Promise<unknown[]> {
  const failures: unknown[] = [];
  for (const [record, value] of made.toReversed()) {
    if (record.dispose === undefined) continue;
    try {
      await record.dispose(value);
    } catch (error) {
      failures.push(error);
    }
  }
  return failures;
}

function throwIfFailed(failures: readonly unknown[]): void {
  if (failures.length > 0) {
    throw new AggregateError(failures, `${failures.length} dispose hook(s) failed.`);
  }
}

/** Checks the graph, creates the singletons in order, and returns the built container. */
export async function buildContainer(bindings: Bindings): Promise<BuiltContainer<object>> {
  checkGraph(bindings);

  const instances = new Map<Token<unknown>, unknown>();
  const created: Made[] = [];
  let stopped = false;

  const record = (token: Token<unknown>) => bindings.get(token)!;

  /** A need of a singleton or transient: never scoped, by the graph check. */
  const resolveShared = (token: Token<unknown>): unknown => {
    const need = record(token);
    return need.lifetime === "singleton" ? instances.get(token) : makeTransient(need);
  };
  const makeTransient = (transient: BindingRecord): unknown =>
    sync(transient, transient.make(...transient.needs.map(resolveShared)));

  /** Creates the singletons that `needs` reaches, directly or through transients, in order. */
  const prepare = async (needs: readonly Token<unknown>[]) => {
    for (const token of needs) {
      const need = record(token);
      if (need.lifetime === "singleton") await create(need);
      else if (need.lifetime === "transient") await prepare(need.needs);
    }
  };
  let failed: string | undefined;
  const create = async (singleton: BindingRecord) => {
    if (instances.has(singleton.token)) return;
    await prepare(singleton.needs);
    let value: unknown;
    try {
      value = await singleton.make(...singleton.needs.map(resolveShared));
    } catch (error) {
      failed = singleton.token.name;
      throw errors.build(singleton.token.name, error);
    }
    instances.set(singleton.token, value);
    created.push([singleton, value]);
  };

  try {
    for (const binding of bindings.values()) {
      if (binding.lifetime === "singleton") await create(binding);
    }
  } catch (error) {
    const failures = await disposeAll(created);
    if (failures.length > 0) {
      throw new AggregateError(
        [error, ...failures],
        `Building "${failed}" failed, and cleanup failed too.`,
        { cause: error },
      );
    }
    throw error;
  }

  const provide: Record<string, unknown> = {};
  for (const binding of bindings.values()) {
    if (binding.lifetime === "singleton") {
      provide[binding.token.name] = instances.get(binding.token);
    } else if (binding.lifetime === "transient") {
      provide[binding.token.name] = () => {
        if (stopped) throw errors.stopped();
        return makeTransient(binding);
      };
    }
  }
  Object.freeze(provide);

  const scope = (metadata: Readonly<Record<string, unknown>> = {}): Scope => {
    if (stopped) throw errors.stopped();
    const frozen = Object.freeze({ ...metadata });
    const values = new Map<Token<unknown>, unknown>();
    const made: Made[] = [];
    let disposed = false;
    let disposing: Promise<void> | undefined;

    const resolve = (token: Token<unknown>): unknown => {
      if (token === scopeMetadataToken) return frozen;
      const binding = bindings.get(token);
      if (binding === undefined) throw errors.unbound(token.name);
      if (binding.lifetime !== "scoped") return resolveShared(token);
      if (values.has(token)) return values.get(token);
      const value = sync(binding, binding.make(...binding.needs.map(resolve)));
      values.set(token, value);
      made.push([binding, value]);
      return value;
    };

    return {
      metadata: frozen,
      get<T>(token: Token<T>): T {
        if (disposed) throw errors.disposed();
        if (stopped) throw errors.stopped();
        return resolve(token) as T;
      },
      run<R>(fn: () => R): R {
        if (disposed) throw errors.disposed();
        return metadataStorage.run(frozen, fn);
      },
      dispose() {
        if (disposing === undefined) {
          disposed = true;
          disposing = metadataStorage.run(frozen, () => disposeAll(made)).then(throwIfFailed);
        }
        return disposing;
      },
    };
  };

  let stopping: Promise<void> | undefined;
  return {
    provide,
    scope,
    stop() {
      if (stopping === undefined) {
        stopped = true;
        stopping = disposeAll(created).then(throwIfFailed);
      }
      return stopping;
    },
  };
}
