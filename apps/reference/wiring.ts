// The reference app's wiring (spec 0005): one chain that binds each contract
// to its implementation. Modules never see it; they read plain keys from
// `provide`.

import { createContainer, scopeMetadataToken, token } from "ala-js/container";
import { createLogger, type Logger } from "ala-js/logging";
import { AuditLogToken, AuditTrailToken, auditTrail, memoryAuditLog } from "./audit.ts";
import { memoryEmployeeStore, type EmployeeStore } from "./modules/employee/index.ts";

/** A transient: every use gets its own counter that starts at 1. */
export const IdMaker = token<() => number>()("idMaker");
export const Employees = token<EmployeeStore>()("employees");
/** Spec 0007: bound first with no needs, so it is created first and disposed last. */
export const LoggerToken = token<Logger>()("logger");

export function wiring(logger: Logger = createLogger({ sinks: [] })) {
  return createContainer()
    .singleton(LoggerToken, { make: () => logger, dispose: (log) => log.close() })
    .transient(IdMaker, {
      make: () => {
        let next = 1;
        return () => next++;
      },
    })
    .singleton(Employees, {
      needs: [IdMaker],
      make: (nextId) => memoryEmployeeStore(nextId),
      dispose: (store) => store.close(),
    })
    .singleton(AuditLogToken, { make: () => memoryAuditLog(), dispose: (log) => log.close() })
    .scoped(AuditTrailToken, {
      needs: [scopeMetadataToken, AuditLogToken],
      // A custom scopeMetadata may leave requestId out; file those entries under "unknown".
      make: (metadata, log) => auditTrail(String(metadata.requestId ?? "unknown"), log),
      dispose: (trail) => trail.flush(),
    });
}
