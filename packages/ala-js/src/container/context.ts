// The one AsyncLocalStorage instance (spec 0005, AC-8). It holds no state of
// its own: each scope's run() sets the store for its own async call chain, so
// two apps in one process stay separate.

import { AsyncLocalStorage } from "node:async_hooks";
import { token, type Token } from "./token.ts";

/** Internal. Only `Scope.run` and `Scope.dispose` set it. */
export const metadataStorage = new AsyncLocalStorage<Readonly<Record<string, unknown>>>();

/** The metadata of the scope whose run() this code is inside, or undefined. */
export function scopeMetadata(): Readonly<Record<string, unknown>> | undefined {
  return metadataStorage.getStore();
}

/** Scoped, bound in every container. Lets a scoped factory receive the metadata as a plain argument. */
export const scopeMetadataToken: Token<Readonly<Record<string, unknown>>, "scopeMetadata"> = token<
  Readonly<Record<string, unknown>>
>()("scopeMetadata");
