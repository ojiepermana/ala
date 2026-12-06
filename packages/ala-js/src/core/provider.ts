// Providers (spec 0008). A provider is a name and a `setup` that receives what
// it needs as one plain argument and returns what it adds, plus an optional
// `stop`. `bootApp` runs providers in list order; nothing runs on import.

import type { ScopeOpener } from "../http/index.ts";

/** What a provider's `setup` returns. `{}` is valid. Other keys are ignored. */
export interface ProviderSetupResult<Adds extends object = {}> {
  /** The named values this provider adds. */
  readonly provide?: Adds | undefined;
  /** Opens one scope per matched request. At most one provider in an app returns it. */
  readonly scopes?: ScopeOpener | undefined;
  /** Runs once at shutdown, or during cleanup of a failed boot. Hooks run in reverse provider order. */
  readonly stop?: (() => void | Promise<void>) | undefined;
}

/**
 * A provider. `Needs` is the record its `setup` reads, `Adds` the record it returns as `provide`.
 * Bare `Provider` (needs `never`) accepts any provider.
 */
export interface Provider<Needs extends object = never, Adds extends object = {}> {
  readonly name: string;
  readonly setup: (needs: Needs) => ProviderSetupResult<Adds> | Promise<ProviderSetupResult<Adds>>;
}

/**
 * An identity function that keeps the types of what `setup` needs and adds, and the literal
 * name, so a `bootApp` type error can name the provider.
 */
export function defineProvider<
  Needs extends object = {},
  Adds extends object = {},
  const Name extends string = string,
>(
  provider: Provider<Needs, Adds> & { readonly name: Name },
): Provider<NoInfer<Needs>, Adds> & { readonly name: Name } {
  return provider;
}
