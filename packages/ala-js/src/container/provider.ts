// containerProvider (spec 0008, AC-9): the container joins an app as one
// provider. Its setup builds the container, adds the built `provide`, opens
// request scopes, and stops the container at its place in the provider order.

import type { Provider } from "../core/index.ts";
import type { BuiltContainer } from "./built.ts";

/**
 * A provider whose `setup` awaits `build(needs).build()`. It adds the built `provide`, returns the
 * built container as `scopes`, and stops it in its `stop`. A `ContainerError` fails the boot.
 */
export function containerProvider<
  Needs extends object,
  Provide extends object,
  const Name extends string = string,
>(
  name: Name,
  build: (needs: Needs) => { build(): Promise<BuiltContainer<Provide>> },
): Provider<Needs, Provide> & { readonly name: Name } {
  return {
    name,
    async setup(needs) {
      const built = await build(needs).build();
      return { provide: built.provide, scopes: built, stop: () => built.stop() };
    },
  };
}
