// Modules (spec 0004). A module is a name and a synchronous `setup` that
// receives its dependencies as one plain argument (spec 0003, rules W1 to W7).

import type { Route } from "../http/index.ts";

/** What a module's `setup` returns. */
export interface ModuleSetupResult {
  /** The routes this module serves. */
  readonly routes?: readonly Route[] | undefined;
  /** Collected but not used until scope 008 designs `uses`. */
  readonly exports?: object | undefined;
  /** Runs once at shutdown. Hooks run in reverse module order. */
  readonly stop?: (() => void | Promise<void>) | undefined;
}

/** A module. `Needs` is the record its `setup` reads. Bare `Module` (needs `never`) accepts any module. */
export interface Module<Needs extends object = never> {
  readonly name: string;
  readonly setup: (needs: Needs) => ModuleSetupResult;
}

/** An identity function that keeps the type of what `setup` needs. */
export function defineModule<Needs extends object = {}>(
  module: Module<Needs>,
): Module<NoInfer<Needs>> {
  return module;
}
