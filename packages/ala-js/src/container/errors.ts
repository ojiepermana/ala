// ContainerError and the exact messages of spec 0005 ("Errors"). Messages name
// tokens and paths only, never a bound value.

/** What kind of wiring mistake a `ContainerError` reports. */
export type ContainerErrorCode =
  | "name"
  | "duplicate"
  | "reserved"
  | "binding"
  | "unbound"
  | "missing"
  | "cycle"
  | "lifetime"
  | "async"
  | "build"
  | "disposed"
  | "stopped";

/** Every error the container throws. `code` says which rule was broken. */
export class ContainerError extends Error {
  readonly code: ContainerErrorCode;

  constructor(code: ContainerErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ContainerError";
    this.code = code;
  }
}

/** The lifetimes a binding can have. Internal. */
export type Lifetime = "singleton" | "transient" | "scoped";

const capitalized = (lifetime: Lifetime) =>
  lifetime === "singleton" ? "Singleton" : lifetime === "transient" ? "Transient" : "Scoped";

const path = (names: readonly string[]) => names.join(" -> ");

export const errors = {
  name: (name: string) =>
    new ContainerError(
      "name",
      `Token name "${name}" is not allowed. Use a camelCase name such as "mailer"; "then" and "toJSON" are reserved.`,
    ),
  bound: (name: string) =>
    new ContainerError(
      "duplicate",
      `Token "${name}" is already bound. Use override() to replace a binding.`,
    ),
  sameName: (name: string) =>
    new ContainerError("duplicate", `Two different tokens are named "${name}".`),
  reserved: () =>
    new ContainerError(
      "reserved",
      `Token "scopeMetadata" is built in and cannot be bound or overridden.`,
    ),
  transientDispose: (name: string) =>
    new ContainerError(
      "binding",
      `Transient "${name}" cannot have a dispose hook. The container does not track transient values.`,
    ),
  unbound: (name: string) => new ContainerError("unbound", `No binding for token "${name}".`),
  missing: (from: string, need: string) =>
    new ContainerError(
      "missing",
      `"${from}" needs "${need}", but no binding for "${need}" exists.`,
    ),
  cycle: (names: readonly string[]) =>
    new ContainerError("cycle", `Circular dependency: ${path(names)}.`),
  lifetime: (lifetime: Lifetime, names: readonly string[]) =>
    new ContainerError(
      "lifetime",
      `${capitalized(lifetime)} "${names[0]}" reaches scoped "${names.at(-1)}" through ${path(names)}. Only a scoped binding may need a scoped binding.`,
    ),
  async: (lifetime: Lifetime, name: string) =>
    new ContainerError(
      "async",
      `${capitalized(lifetime)} "${name}" returned a promise. Only singleton factories may be async.`,
    ),
  build: (name: string, cause: unknown) =>
    new ContainerError("build", `Building "${name}" failed.`, { cause }),
  disposed: () => new ContainerError("disposed", "This scope is disposed."),
  stopped: () => new ContainerError("stopped", "This container is stopped."),
};
