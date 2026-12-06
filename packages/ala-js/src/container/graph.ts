// The graph check (spec 0005, AC-5). It reads only the declared `needs`, so it
// runs no user code. The three checks run in this order: missing, cycle,
// lifetime. Internal.

import { scopeMetadataToken } from "./context.ts";
import { errors, type Lifetime } from "./errors.ts";
import type { Token } from "./token.ts";

/** One binding as the container stores it. Internal. */
export interface BindingRecord {
  readonly token: Token<unknown>;
  readonly lifetime: Lifetime;
  readonly needs: readonly Token<unknown>[];
  readonly make: (...values: unknown[]) => unknown;
  readonly dispose: ((value: unknown) => void | Promise<void>) | undefined;
}

/** Bindings in the order of their first bind call. Internal. */
export type Bindings = ReadonlyMap<Token<unknown>, BindingRecord>;

/** Throws the first wiring mistake in the declared graph, or returns. */
export function checkGraph(bindings: Bindings): void {
  const lifetimeOf = (token: Token<unknown>): Lifetime | undefined =>
    token === scopeMetadataToken ? "scoped" : bindings.get(token)?.lifetime;
  const needsOf = (token: Token<unknown>) => bindings.get(token)?.needs ?? [];

  for (const record of bindings.values()) {
    for (const need of record.needs) {
      if (lifetimeOf(need) === undefined) throw errors.missing(record.token.name, need.name);
    }
  }

  const done = new Set<Token<unknown>>();
  const stack: Token<unknown>[] = [];
  const visit = (token: Token<unknown>) => {
    if (done.has(token)) return;
    const index = stack.indexOf(token);
    if (index !== -1) throw errors.cycle([...stack.slice(index), token].map((t) => t.name));
    stack.push(token);
    for (const need of needsOf(token)) visit(need);
    stack.pop();
    done.add(token);
  };
  for (const token of bindings.keys()) visit(token);

  // The graph has no cycle now, so the walk ends. `clean` remembers tokens that reach no scoped binding.
  const clean = new Set<Token<unknown>>();
  const pathToScoped = (
    token: Token<unknown>,
    path: readonly Token<unknown>[],
  ): readonly Token<unknown>[] | undefined => {
    for (const need of needsOf(token)) {
      const next = [...path, need];
      if (lifetimeOf(need) === "scoped") return next;
      if (clean.has(need)) continue;
      const found = pathToScoped(need, next);
      if (found !== undefined) return found;
      clean.add(need);
    }
    return undefined;
  };
  for (const record of bindings.values()) {
    if (record.lifetime === "scoped") continue;
    const found = pathToScoped(record.token, [record.token]);
    if (found !== undefined)
      throw errors.lifetime(
        record.lifetime,
        found.map((t) => t.name),
      );
  }
}
