// Secret values (spec 0006, AC-8): a wrapper that prints as [redacted] on every
// path a value usually leaks through, and gives the value back only on reveal().

/** A value that never prints. Only `reveal()` returns it. */
export interface Secret<T> {
  reveal(): T;
}

const REDACTED = "[redacted]";

/** Not exported: only `secret()` makes one, and `isSecret()` recognizes it by its private field. */
class SecretValue<T> implements Secret<T> {
  readonly #value: T;

  constructor(value: T) {
    this.#value = value;
    Object.freeze(this);
  }

  static is(value: unknown): value is SecretValue<unknown> {
    return typeof value === "object" && value !== null && #value in value;
  }

  reveal(): T {
    return this.#value;
  }

  toString(): string {
    return REDACTED;
  }

  toJSON(): string {
    return REDACTED;
  }

  /** Read by `console.log`, `Bun.inspect`, and `node:util` `inspect`. */
  [Symbol.for("nodejs.util.inspect.custom")](): string {
    return `Secret(${REDACTED})`;
  }
}

/** Wraps a value so it never prints. A `Secret` comes back as the same object. */
export function secret<T>(value: T | Secret<T>): Secret<T> {
  return SecretValue.is(value) ? (value as Secret<T>) : new SecretValue(value as T);
}

/** True only for a value made by `secret()`. */
export function isSecret(value: unknown): value is Secret<unknown> {
  return SecretValue.is(value);
}

/** Splits on commas, trims each part, drops empty parts. Shared with `isKeyList` through `secretList`. */
function splitList(value: string): string[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

/** Splits a comma separated value, trims each part, drops empty parts, wraps each. */
export function secretList(value: string | undefined): readonly Secret<string>[] {
  if (value === undefined) return Object.freeze([]);
  return Object.freeze(splitList(value).map((part) => secret(part)));
}
