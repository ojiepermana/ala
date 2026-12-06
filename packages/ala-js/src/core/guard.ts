// The guard view (spec 0004, moved out of app.ts by spec 0008). Modules and
// providers both read their needs through it: a frozen copy of the record
// where reading a missing key throws a clear boot error while setup runs.

const UNGUARDED = new Set(["then", "toJSON"]);

/** A guard view, its release, and a check that tells the guard's own errors from others. */
export interface Guard<T extends object> {
  readonly view: T;
  /** Turns the guard off. Reads after this return `undefined` for a missing key. */
  release(): void;
  /** True when `error` is an error this guard threw. */
  threw(error: unknown): boolean;
}

/** A frozen copy of `record` whose missing string keys throw `new Error(message(key))` until released. */
export function guardView<T extends object>(record: T, message: (key: string) => string): Guard<T> {
  const copy = Object.freeze({ ...record });
  const thrown = new WeakSet<object>();
  let active = true;
  const view = new Proxy(copy, {
    get(target, key, receiver) {
      if (active && typeof key === "string" && !UNGUARDED.has(key) && !Object.hasOwn(target, key)) {
        const error = new Error(message(key));
        thrown.add(error);
        throw error;
      }
      return Reflect.get(target, key, receiver) as unknown;
    },
  });
  return {
    view,
    release: () => {
      active = false;
    },
    threw: (error) => typeof error === "object" && error !== null && thrown.has(error),
  };
}
