// ConfigError and the fixed startup messages of spec 0006 (AC-3, AC-7, AC-19).
// A message names settings and rules only, never a value.

/** One problem with one setting. `name` is the setting, `message` the rule it broke. */
export interface ConfigIssue {
  readonly name: string;
  readonly message: string;
}

/** What kind of failure a `ConfigError` reports. */
export type ConfigErrorCode =
  "invalid" | "async_schema" | "schema_threw" | "map_threw" | "async_map";

/** The only error `loadConfig` and `readEnvironment` throw. */
export class ConfigError extends Error {
  readonly code: ConfigErrorCode;
  readonly issues: readonly ConfigIssue[];

  constructor(code: ConfigErrorCode, message: string, issues: readonly ConfigIssue[] = []) {
    super(message);
    this.name = "ConfigError";
    this.code = code;
    this.issues = Object.freeze(issues.map((issue) => Object.freeze({ ...issue })));
  }
}

const PREFIX = "Invalid configuration:";

/** AC-3: one line per issue, two spaces, name, colon, space, text. */
export function invalidConfig(issues: readonly ConfigIssue[]): ConfigError {
  const lines = issues.map(({ name, message }) => `  ${name}: ${message}`);
  return new ConfigError("invalid", [PREFIX, ...lines].join("\n"), issues);
}

export function asyncSchema(): ConfigError {
  return new ConfigError("async_schema", `${PREFIX} the schema must validate synchronously.`);
}

export function asyncMap(): ConfigError {
  return new ConfigError("async_map", `${PREFIX} the map function must return synchronously.`);
}

/** The class name of a thrown `Error`, when it is a plain identifier. Never its message. */
function className(thrown: unknown): string | undefined {
  if (!(thrown instanceof Error)) return undefined;
  const name: unknown = thrown.constructor?.name;
  return typeof name === "string" && /^[A-Za-z_$][\w$]*$/.test(name) ? name : undefined;
}

function withClass(text: string, thrown: unknown): string {
  const name = className(thrown);
  return `${PREFIX} ${text}${name === undefined ? "" : ` (${name})`}.`;
}

/** AC-19: the thrown value is dropped on purpose, because its message may repeat a value. */
export function schemaThrew(thrown: unknown): ConfigError {
  return new ConfigError("schema_threw", withClass("the schema threw while validating", thrown));
}

export function mapThrew(thrown: unknown): ConfigError {
  return new ConfigError("map_threw", withClass("the map function threw", thrown));
}
