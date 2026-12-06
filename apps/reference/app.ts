// Builds the app. Importing this file builds nothing, opens no port, and reads
// no environment variable; main.ts calls createReferenceApp.

import { bootApp, type App, type Provider } from "ala-js";
import { containerProvider, scopeMetadata } from "ala-js/container";
import { createLogger, type Logger } from "ala-js/logging";
import { auditLogProvider, type AuditLog } from "./audit.ts";
import { employee } from "./modules/employee/index.ts";
import { wiring } from "./wiring.ts";

type Wiring = ReturnType<typeof wiring>;

/**
 * Boots a fresh app through two providers, in order: the audit log, then the container that
 * needs it. `app.stop()` stops the store, then the audit log, then closes the logger.
 */
export function createReferenceApp(options?: {
  /** Defaults to a logger with no sinks, so tests stay silent. `app.stop()` closes it. */
  readonly logger?: Logger | undefined;
  /** Defaults to `auditLogProvider`. A test passes a provider that adds its own fake. */
  readonly auditLog?: Provider<{}, { auditLog: AuditLog }> | undefined;
  /** Overrides bindings, for example with test fakes. */
  readonly configure?: ((builder: Wiring) => Wiring) | undefined;
  readonly scopeMetadata?: ((request: Request) => Record<string, unknown>) | undefined;
}): Promise<App> {
  const configure = options?.configure ?? ((builder: Wiring) => builder);
  const logger = options?.logger ?? createLogger({ sinks: [], context: scopeMetadata });
  return bootApp({
    logger,
    scopeMetadata: options?.scopeMetadata,
    providers: [
      options?.auditLog ?? auditLogProvider,
      containerProvider("wiring", ({ auditLog }: { auditLog: AuditLog }) =>
        configure(wiring(auditLog)),
      ),
    ],
    modules: [employee],
  });
}
