// The environment name (spec 0006, AC-6): NODE_ENV, unset or empty means
// development, and only three exact spellings are allowed.

import { invalidConfig, type ConfigIssue } from "./errors.ts";

/** The environment an app runs in. */
export type Environment = "development" | "test" | "production";

const ENVIRONMENTS: ReadonlySet<string> = new Set<Environment>([
  "development",
  "test",
  "production",
]);

/** The issue for an unknown `NODE_ENV`. */
export const NODE_ENV_ISSUE: ConfigIssue = Object.freeze({
  name: "NODE_ENV",
  message: "must be development, test, or production.",
});

/** Reads `NODE_ENV` from a record. An unknown value falls back to development and returns the issue. */
export function environmentOf(record: Readonly<Record<string, string | undefined>>): {
  readonly environment: Environment;
  readonly issue: ConfigIssue | undefined;
} {
  const value = record["NODE_ENV"];
  if (value === undefined || value === "") return { environment: "development", issue: undefined };
  if (ENVIRONMENTS.has(value)) return { environment: value as Environment, issue: undefined };
  return { environment: "development", issue: NODE_ENV_ISSUE };
}

/**
 * The environment name, for code that needs it before config is loaded (such as
 * the CLI). Defaults to `Bun.env`. Throws a `ConfigError` for an unknown value.
 */
export function readEnvironment(
  env: Readonly<Record<string, string | undefined>> = Bun.env,
): Environment {
  const { environment, issue } = environmentOf(env);
  if (issue !== undefined) throw invalidConfig([issue]);
  return environment;
}
