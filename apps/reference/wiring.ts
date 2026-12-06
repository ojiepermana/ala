// The reference app's wiring (spec 0005): one chain that binds each contract
// to its implementation. Modules never see it; they read plain keys from
// `provide`. Since spec 0008 it takes the audit log as a plain argument: the
// logger and the audit log come from bootApp and their own provider.

import { createContainer, scopeMetadataToken, token } from "ala-js/container";
import { AuditTrailToken, auditTrail, type AuditLog } from "./audit.ts";
import { memoryEmployeeStore, type EmployeeStore } from "./modules/employee/index.ts";

/** A transient: every use gets its own counter that starts at 1. */
export const IdMaker = token<() => number>()("idMaker");
export const Employees = token<EmployeeStore>()("employees");

export function wiring(auditLog: AuditLog) {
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
    .scoped(AuditTrailToken, {
      needs: [scopeMetadataToken],
      // A custom scopeMetadata may leave requestId out; file those entries under "unknown".
      make: (metadata) => auditTrail(String(metadata.requestId ?? "unknown"), auditLog),
      dispose: (trail) => trail.flush(),
    });
}
