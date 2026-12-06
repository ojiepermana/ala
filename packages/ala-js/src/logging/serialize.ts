// The one walk over field values (spec 0007, AC-6 to AC-8). It turns any value
// into frozen, plain JSON data, hides redacted keys before their values are
// read, and never throws: a value that cannot be read becomes `[unreadable]`.

import type { JsonValue } from "./contracts.ts";

/** The keys hidden by default. A key matches when its normalized form ends with one of these, or with one plus `s`. */
export const DEFAULT_REDACT_KEYS: readonly string[] = Object.freeze([
  "password",
  "passwd",
  "secret",
  "token",
  "authorization",
  "cookie",
  "credential",
  "apikey",
  "privatekey",
]);

export const REDACTED = "[redacted]";
const UNREADABLE = "[unreadable]";
const CIRCULAR = "[circular]";
const TRUNCATED = "[truncated]";
/** A value at this depth or deeper becomes `[truncated]`. A top level field value is depth 1. */
const MAX_DEPTH = 9;

type JsonObject = Record<string, JsonValue>;

/** Lower case, with every `_` and `-` removed. */
const normalize = (key: string) => key.toLowerCase().replaceAll(/[_-]/g, "");

const REDACT_ENTRY_ERROR = "redact entries must be strings with at least one letter or digit.";

/** Checks and normalizes the `redact` option. Throws a `TypeError` on a bad entry. */
export function normalizeRedactList(entries: readonly unknown[]): readonly string[] {
  const normalized: string[] = [];
  for (const entry of entries) {
    if (typeof entry !== "string") throw new TypeError(REDACT_ENTRY_ERROR);
    const key = normalize(entry);
    if (key === "") throw new TypeError(REDACT_ENTRY_ERROR);
    normalized.push(key);
  }
  return Object.freeze(normalized);
}

/** The normalized default list. */
export const DEFAULT_REDACT_LIST = normalizeRedactList(DEFAULT_REDACT_KEYS);

function isRedacted(key: string, redact: readonly string[]): boolean {
  if (redact.length === 0) return false;
  const name = normalize(key);
  for (const entry of redact) {
    if (name.endsWith(entry) || name.endsWith(`${entry}s`)) return true;
  }
  return false;
}

/** A plain object: its prototype is `Object.prototype` or `null`. May throw on a Proxy. */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}

const newObject = () => Object.create(null) as JsonObject;

interface Walk {
  readonly redact: readonly string[];
  /** The objects on the current path, for `[circular]`. */
  readonly path: Set<object>;
}

/** Reads `source[key]` and walks it. A throw while reading gives `[unreadable]`. */
function readAndWalk(source: object, key: PropertyKey, depth: number, walk: Walk) {
  let value: unknown;
  try {
    value = (source as Record<PropertyKey, unknown>)[key];
  } catch {
    return UNREADABLE;
  }
  return walkValue(value, depth, walk, false);
}

/** Sets `key` on `target`: `[redacted]` without reading when the key matches, else the walked value. */
function put(target: JsonObject, key: string, source: object, depth: number, walk: Walk) {
  if (isRedacted(key, walk.redact)) {
    target[key] = REDACTED;
    return;
  }
  const value = readAndWalk(source, key, depth, walk);
  if (value !== undefined) target[key] = value;
}

function walkError(error: Error, depth: number, walk: Walk): JsonValue {
  const out = newObject();
  for (const key of ["name", "message", "stack"]) put(out, key, error, depth + 1, walk);
  for (const key of Object.keys(error)) {
    if (key === "name" || key === "message" || key === "stack" || key === "cause") continue;
    if (key === "errors" && error instanceof AggregateError) continue;
    put(out, key, error, depth + 1, walk);
  }
  if (Object.hasOwn(error, "cause")) put(out, "cause", error, depth + 1, walk);
  if (error instanceof AggregateError) put(out, "errors", error, depth + 1, walk);
  return Object.freeze(out);
}

function walkObject(value: object, depth: number, walk: Walk): JsonValue {
  if (value instanceof Error) return walkError(value, depth, walk);
  if (value instanceof Map) {
    const out = newObject();
    for (const [key, entry] of value) {
      const name = String(key);
      if (isRedacted(name, walk.redact)) {
        out[name] = REDACTED;
        continue;
      }
      const walked = walkValue(entry, depth + 1, walk, false);
      if (walked !== undefined) out[name] = walked;
    }
    return Object.freeze(out);
  }
  if (value instanceof Set) {
    const out: JsonValue[] = [];
    for (const entry of value) out.push(walkValue(entry, depth + 1, walk, false) ?? null);
    return Object.freeze(out);
  }
  if (Array.isArray(value)) {
    const out: JsonValue[] = [];
    const length = (value as unknown[]).length;
    for (let index = 0; index < length; index++) {
      out.push(readAndWalk(value, index, depth + 1, walk) ?? null);
    }
    return Object.freeze(out);
  }
  const out = newObject();
  for (const key of Object.keys(value)) put(out, key, value, depth + 1, walk);
  return Object.freeze(out);
}

/**
 * Turns one value into JSON data. `undefined` means "drop it" (in an object) or `null` (in an
 * array). `afterToJSON` is true for the result of a `toJSON` call, which is not called again.
 */
function walkValue(
  value: unknown,
  depth: number,
  walk: Walk,
  afterToJSON: boolean,
): JsonValue | undefined {
  try {
    if (depth >= MAX_DEPTH) return TRUNCATED;
    switch (typeof value) {
      case "string":
      case "boolean":
        return value;
      case "number":
        return Number.isFinite(value) ? value : null;
      case "bigint":
        return value.toString();
      case "undefined":
      case "function":
      case "symbol":
        return undefined;
    }
    if (value === null) return null;
    const object = value as object;
    if (!afterToJSON) {
      const toJSON = (object as { toJSON?: unknown }).toJSON;
      if (typeof toJSON === "function") {
        return walkValue(toJSON.call(object) as unknown, depth, walk, true);
      }
    }
    if (walk.path.has(object)) return CIRCULAR;
    walk.path.add(object);
    try {
      return walkObject(object, depth, walk);
    } finally {
      walk.path.delete(object);
    }
  } catch {
    return UNREADABLE;
  }
}

/**
 * Walks a fields record: each top level value is depth 1. Returns a frozen object with no
 * prototype. Never throws; a record whose keys cannot be listed gives `{ value: "[unreadable]" }`.
 */
export function serializeFields(
  fields: Readonly<Record<string, unknown>>,
  redact: readonly string[],
): Readonly<JsonObject> {
  const walk: Walk = { redact, path: new Set([fields]) };
  const out = newObject();
  try {
    for (const key of Object.keys(fields)) put(out, key, fields, 1, walk);
  } catch {
    const unreadable = newObject();
    unreadable.value = UNREADABLE;
    return Object.freeze(unreadable);
  }
  return Object.freeze(out);
}

/**
 * Turns the second argument of a log call into a fields record: an `Error` counts as
 * `{ error }`, a plain object is used as is, `undefined` is no fields, and anything else counts
 * as `{ value }`. May throw on a hostile Proxy; the caller catches.
 */
export function fieldsOf(argument: unknown): Readonly<Record<string, unknown>> | undefined {
  if (argument === undefined) return undefined;
  if (argument instanceof Error) return { error: argument };
  if (isPlainObject(argument)) return argument;
  return { value: argument };
}
