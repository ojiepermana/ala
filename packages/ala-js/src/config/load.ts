// loadConfig (spec 0006, "Public surface: ala-js/config"): validate the
// environment once, synchronously, report every problem in one safe message,
// and hand back a deep frozen, typed object.

import type { StandardSchemaV1 } from "../support/index.ts";
import { environmentOf, type Environment } from "./environment.ts";
import {
  asyncMap,
  asyncSchema,
  invalidConfig,
  mapThrew,
  schemaThrew,
  type ConfigIssue,
} from "./errors.ts";
import type { Secret } from "./secret.ts";

type EnvRecord = Readonly<Record<string, string | undefined>>;

export interface LoadConfigOptions<S extends StandardSchemaV1, T> {
  readonly schema: S;
  readonly map: (
    values: StandardSchemaV1.InferOutput<S>,
    context: { readonly environment: Environment },
  ) => T;
  /** Defaults to `Bun.env`. Tests pass a plain record. */
  readonly env?: EnvRecord | undefined;
  /** Names whose startup errors use fixed text. Added to the name pattern. */
  readonly secrets?: readonly string[] | undefined;
}

/** The read only view of what `loadConfig` returns. A `Secret` and a function stay as they are. */
export type DeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends Secret<unknown>
    ? T
    : T extends readonly (infer U)[]
      ? readonly DeepReadonly<U>[]
      : T extends object
        ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
        : T;

/** AC-5: names that are secret without being listed. */
const SECRET_NAME = /KEY|SECRET|TOKEN|PASS|CREDENTIAL|AUTH|PRIVATE|DSN|URL$/i;
/** AC-4: shorter values are not scrubbed. */
const MIN_SCRUB_LENGTH = 4;
const REDACTED = "[redacted]";

/** Validates the environment with `schema`, calls `map` once, and returns the result deep frozen. */
export function loadConfig<S extends StandardSchemaV1, T>(
  options: LoadConfigOptions<S, T>,
): DeepReadonly<T> {
  // Step 1: copy the record without empty or missing values (AC-2).
  const record = withoutEmpty(options.env ?? Bun.env);

  // Step 2: the environment name (AC-6).
  const { environment, issue: environmentIssue } = environmentOf(record);

  // Step 3: validate, synchronously (AC-7, AC-19).
  let returned: unknown;
  try {
    returned = options.schema["~standard"].validate(record);
  } catch (error) {
    throw schemaThrew(error);
  }
  if (isThenable(returned)) {
    try {
      returned.then(undefined, () => {});
    } catch {
      // A thenable whose then throws cannot reject later either.
    }
    throw asyncSchema();
  }
  // A result that is not an object breaks the Standard Schema contract. It
  // counts as a failure with no issues, so it prints `config: is invalid.`.
  const result: { readonly value?: unknown; readonly issues?: unknown } =
    typeof returned === "object" && returned !== null ? returned : { issues: [] };

  // Step 4: turn validator issues into safe lines (AC-3, AC-4, AC-5).
  const validatorIssues = safeRead(() => result.issues, []);
  if (Array.isArray(validatorIssues) || environmentIssue !== undefined) {
    const isSecretName = secretNames(options.secrets);
    const issues: ConfigIssue[] = environmentIssue === undefined ? [] : [environmentIssue];
    const seen = new Set(issues.map((issue) => issue.name));
    if (Array.isArray(validatorIssues) && validatorIssues.length === 0) {
      issues.push({ name: "config", message: "is invalid." });
    }
    for (const issue of (validatorIssues ?? []) as readonly unknown[]) {
      const name = safeRead(() => nameOf(issue as StandardSchemaV1.Issue), "config");
      if (seen.has(name)) continue;
      seen.add(name);
      issues.push({ name, message: textOf(issue, name, record, isSecretName) });
    }
    throw invalidConfig(issues);
  }

  // Step 5: map once and freeze (AC-1, AC-19).
  let mapped: T;
  try {
    const values = result.value;
    mapped = options.map(values as StandardSchemaV1.InferOutput<S>, { environment });
  } catch (error) {
    throw mapThrew(error);
  }
  if (isThenable(mapped)) {
    try {
      mapped.then(undefined, () => {});
    } catch {
      // A thenable whose then throws cannot reject later either.
    }
    throw asyncMap();
  }
  return deepFreeze(mapped) as DeepReadonly<T>;
}

function withoutEmpty(env: EnvRecord): Record<string, string> {
  // fromEntries defines own properties, so a variable named __proto__ stays a plain key.
  return Object.fromEntries(
    Object.entries(env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined && entry[1] !== "",
    ),
  );
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

function secretNames(listed: readonly string[] | undefined): (name: string) => boolean {
  const exact = new Set(listed ?? []);
  return (name) => exact.has(name) || SECRET_NAME.test(name);
}

/**
 * Reads a value from validator output, which may be malformed or carry a
 * throwing getter. A throw gives the fallback; the thrown value is dropped,
 * because its message may repeat a value.
 */
function safeRead<V>(read: () => V, fallback: V): V {
  try {
    return read();
  } catch {
    return fallback;
  }
}

/** The first path segment, else `config`. Deeper segments are ignored. */
function nameOf(issue: StandardSchemaV1.Issue): string {
  if (typeof issue !== "object" || issue === null) return "config";
  const first = issue.path?.[0];
  if (first === undefined) return "config";
  if (typeof first === "object" && first !== null) return String(first.key);
  return String(first);
}

function textOf(
  issue: unknown,
  name: string,
  record: Readonly<Record<string, string>>,
  isSecretName: (name: string) => boolean,
): string {
  if (isSecretName(name)) return Object.hasOwn(record, name) ? "is invalid." : "is missing.";

  const values: string[] = [];
  if (Object.hasOwn(record, name)) values.push(record[name]!);
  for (const [key, value] of Object.entries(record)) {
    if (isSecretName(key)) values.push(value);
  }
  // Only a string message is used. Anything else, or a getter that throws,
  // gives the fixed text, so a malformed issue can never print a value.
  const message = safeRead(() => (issue as { readonly message?: unknown }).message, undefined);
  if (typeof message !== "string" || message === "") return "is invalid.";
  const text = scrub(message, values);
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/**
 * Replaces each received value, raw and JSON escaped, with [redacted]. One pass
 * with the longest values first, so a shorter value never matches inside a
 * longer one or inside an earlier [redacted].
 */
function scrub(message: string, values: readonly string[]): string {
  const forms = new Set<string>();
  for (const value of values) {
    if (value.length < MIN_SCRUB_LENGTH) continue;
    forms.add(value);
    forms.add(JSON.stringify(value).slice(1, -1));
  }
  if (forms.size === 0) return message;
  const pattern = [...forms]
    .toSorted((a, b) => b.length - a.length)
    .map((form) => form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  return message.replace(new RegExp(pattern, "g"), REDACTED);
}

/** Freezes plain objects and arrays, recursively. Anything else (a Secret, a Date, a URL) is left as it is. */
function deepFreeze(value: unknown, seen = new WeakSet<object>()): unknown {
  if (typeof value !== "object" || value === null || seen.has(value)) return value;
  const prototype: unknown = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor !== undefined && "value" in descriptor) deepFreeze(descriptor.value, seen);
  }
  return Object.freeze(value);
}
