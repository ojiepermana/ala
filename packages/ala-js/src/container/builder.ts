// The builder (spec 0005). Each bind call records a token, a lifetime, the
// tokens it needs, and a factory, and returns the same builder with a wider
// type. build() checks the graph and computes `provide`.

import { buildContainer, type BuiltContainer } from "./built.ts";
import { scopeMetadataToken } from "./context.ts";
import { errors, type Lifetime } from "./errors.ts";
import type { BindingRecord } from "./graph.ts";
import type { Token } from "./token.ts";

/** The values of a `needs` list, in order. With `needs` left out it is `[]`, so `make` takes nothing. */
export type Values<Needs extends readonly Token<unknown>[]> = {
  -readonly [K in keyof Needs]: Needs[K] extends Token<infer V> ? V : never;
};

/**
 * `Made`, unless it is or may be a promise (a union such as `X | Promise<X>` counts), which turns
 * the return type into `never`. A token whose own type is a promise passes here; the run time
 * check catches it.
 */
type Sync<T, Made> = [T] extends [PromiseLike<unknown>]
  ? Made
  : Made & ([Extract<Made, PromiseLike<unknown>>] extends [never] ? unknown : never);

/** `Made` is what `make` returns: the implementation, which may be wider than the contract T. */
export interface SingletonBinding<T, Needs extends readonly Token<unknown>[], Made extends T> {
  readonly needs?: Needs;
  readonly make: (...values: NoInfer<Values<Needs>>) => Made | Promise<Made>;
  readonly dispose?: (value: NoInfer<Made>) => void | Promise<void>;
}

/** A scoped factory must be synchronous: a promise here is a type error. */
export interface ScopedBinding<T, Needs extends readonly Token<unknown>[], Made extends T> {
  readonly needs?: Needs;
  readonly make: (...values: NoInfer<Values<Needs>>) => Sync<T, Made>;
  readonly dispose?: (value: NoInfer<Made>) => void | Promise<void>;
}

/** A transient factory must be synchronous and has no dispose hook. */
export interface TransientBinding<T, Needs extends readonly Token<unknown>[], Made extends T = T> {
  readonly needs?: Needs;
  readonly make: (...values: NoInfer<Values<Needs>>) => Sync<T, Made>;
}

export interface ContainerBuilder<Provide extends object> {
  /** One instance per build, created at build time. Appears in `provide` as the value. */
  singleton<
    T,
    Name extends string,
    const Needs extends readonly Token<unknown>[] = [],
    Made extends T = T,
  >(
    token: Token<T, Name>,
    binding: SingletonBinding<T, Needs, Made>,
  ): ContainerBuilder<Provide & { readonly [K in Name]: T }>;
  /** A fresh value on every use. Appears in `provide` as a function. */
  transient<
    T,
    Name extends string,
    const Needs extends readonly Token<unknown>[] = [],
    Made extends T = T,
  >(
    token: Token<T, Name>,
    binding: TransientBinding<T, Needs, Made>,
  ): ContainerBuilder<Provide & { readonly [K in Name]: () => T }>;
  /** One value per scope, created on first use. Never appears in `provide`. */
  scoped<
    T,
    Name extends string,
    const Needs extends readonly Token<unknown>[] = [],
    Made extends T = T,
  >(
    token: Token<T, Name>,
    binding: ScopedBinding<T, Needs, Made>,
  ): ContainerBuilder<Provide>;
  /**
   * Replaces the factory, needs, and dispose of a bound token and keeps its lifetime and position.
   * The builder's type does not record lifetimes, so the binding is loose here and checked at run time.
   */
  override<T, const Needs extends readonly Token<unknown>[] = [], Made extends T = T>(
    token: Token<T>,
    binding: {
      readonly needs?: Needs;
      readonly make: (...values: NoInfer<Values<Needs>>) => Made | Promise<Made>;
      readonly dispose?: (value: NoInfer<Made>) => void | Promise<void>;
    },
  ): ContainerBuilder<Provide>;
  /** Checks the graph, creates the singletons, and returns plain values. Every call is independent. */
  build(): Promise<BuiltContainer<Provide>>;
}

interface LooseBinding {
  readonly needs?: readonly Token<unknown>[];
  readonly make: (...values: never[]) => unknown;
  readonly dispose?: (value: never) => void | Promise<void>;
}

const isReserved = (token: Token<unknown>) =>
  token === scopeMetadataToken || token.name === scopeMetadataToken.name;

function toRecord(token: Token<unknown>, lifetime: Lifetime, binding: LooseBinding): BindingRecord {
  return Object.freeze({
    token,
    lifetime,
    needs: Object.freeze([...(binding.needs ?? [])]),
    make: binding.make as BindingRecord["make"],
    dispose: binding.dispose as BindingRecord["dispose"],
  });
}

/** A new, empty builder. Wiring is written as one chain, because each call widens the type. */
// oxlint-disable-next-line typescript/no-empty-object-type -- the empty provide record.
export function createContainer(): ContainerBuilder<{}> {
  // A Map keeps a key's first position when it is set again, so override keeps the creation order.
  const bindings = new Map<Token<unknown>, BindingRecord>();
  const names = new Set<string>();

  const bind = (lifetime: Lifetime, token: Token<unknown>, binding: LooseBinding) => {
    if (isReserved(token)) throw errors.reserved();
    if (bindings.has(token)) throw errors.bound(token.name);
    if (names.has(token.name)) throw errors.sameName(token.name);
    if (lifetime === "transient" && binding.dispose !== undefined) {
      throw errors.transientDispose(token.name);
    }
    names.add(token.name);
    bindings.set(token, toRecord(token, lifetime, binding));
    return builder;
  };

  const builder = {
    singleton: (token: Token<unknown>, binding: LooseBinding) => bind("singleton", token, binding),
    transient: (token: Token<unknown>, binding: LooseBinding) => bind("transient", token, binding),
    scoped: (token: Token<unknown>, binding: LooseBinding) => bind("scoped", token, binding),
    override(token: Token<unknown>, binding: LooseBinding) {
      if (isReserved(token)) throw errors.reserved();
      const current = bindings.get(token);
      if (current === undefined) throw errors.unbound(token.name);
      if (current.lifetime === "transient" && binding.dispose !== undefined) {
        throw errors.transientDispose(token.name);
      }
      bindings.set(token, toRecord(token, current.lifetime, binding));
      return builder;
    },
    // The copy is taken now, before buildContainer's first await.
    build: () => buildContainer(new Map(bindings)),
  };
  // oxlint-disable-next-line typescript/no-empty-object-type -- the empty provide record.
  return builder as unknown as ContainerBuilder<{}>;
}
