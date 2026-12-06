// The reference app's wiring (spec 0005): one chain that binds each contract
// to its implementation. Modules never see it; they read plain keys from
// `provide`.

import { createContainer, scopeMetadataToken, token } from "ala-js/container";
import { AuditLogToken, AuditTrailToken, auditTrail, memoryAuditLog } from "./audit.ts";
import { memoryEmployeeStore, type EmployeeStore } from "./modules/employee/index.ts";

/** A transient: every use gets its own counter that starts at 1. */
export const IdMaker = token<() => number>()("idMaker");
export const Employees = token<EmployeeStore>()("employees");

export function wiring() {
  return createContainer()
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
