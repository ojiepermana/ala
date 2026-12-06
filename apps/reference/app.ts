// Builds and exports the app. Importing this file builds the container but
// opens no port and reads no environment variable; only main.ts does those
// things.

import { createApp, type App } from "ala-js";
import { employee } from "./modules/employee/index.ts";
import { wiring } from "./wiring.ts";

type Wiring = ReturnType<typeof wiring>;

/** Builds a fresh app. `configure` can override bindings, for example with test fakes. */
export async function createReferenceApp(options?: {
  readonly configure?: ((builder: Wiring) => Wiring) | undefined;
  readonly scopeMetadata?: ((request: Request) => Record<string, unknown>) | undefined;
}): Promise<App> {
  const configure = options?.configure ?? ((builder: Wiring) => builder);
  const built = await configure(wiring()).build();
  try {
    return createApp({
      provide: built.provide,
      scopes: built,
      scopeMetadata: options?.scopeMetadata,
      modules: [employee],
    });
  } catch (error) {
    // A boot error after build() still releases the singletons it made.
    await built.stop();
    throw error;
  }
}

export const app = await createReferenceApp();
