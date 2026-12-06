// Builds the app. Importing this file builds nothing, opens no port, and reads
// no environment variable; main.ts calls createReferenceApp.

import { createApp, type App } from "ala-js";
import { scopeMetadata } from "ala-js/container";
import { createLogger, type Logger } from "ala-js/logging";
import { employee } from "./modules/employee/index.ts";
import { wiring } from "./wiring.ts";

type Wiring = ReturnType<typeof wiring>;

/** Builds a fresh app. `configure` can override bindings, for example with test fakes. */
export async function createReferenceApp(options?: {
  readonly configure?: ((builder: Wiring) => Wiring) | undefined;
  readonly scopeMetadata?: ((request: Request) => Record<string, unknown>) | undefined;
  /** Defaults to a logger with no sinks, so tests stay silent. `app.stop()` closes it. */
  readonly logger?: Logger | undefined;
}): Promise<App> {
  const configure = options?.configure ?? ((builder: Wiring) => builder);
  const logger = options?.logger ?? createLogger({ sinks: [], context: scopeMetadata });
  const built = await configure(wiring(logger)).build();
  try {
    return createApp({
      provide: built.provide,
      scopes: built,
      scopeMetadata: options?.scopeMetadata,
      logger,
      modules: [employee],
    });
  } catch (error) {
    // A boot error after build() still releases the singletons it made.
    await built.stop();
    throw error;
  }
}
