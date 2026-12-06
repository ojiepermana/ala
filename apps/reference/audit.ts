// The audit trail (spec 0005): a scoped value that collects what one request
// did and writes it to a shared log when the request's scope is disposed. It
// imports nothing from the modules. Since spec 0008 the shared log comes from
// its own provider, which closes it after the container stops.

import { defineProvider } from "ala-js";
import { scopeMetadata, token } from "ala-js/container";

export interface AuditEntry {
  readonly action: string;
  /** The request id `scopeMetadata()` returned when the entry was recorded. */
  readonly seenRequestId: string | undefined;
}

export interface AuditLog {
  write(requestId: string, entries: readonly AuditEntry[]): void;
  close(): void;
}

export interface AuditTrail {
  record(action: string): void;
  flush(): void;
}

/**
 * An audit log in memory. `trails` holds the entries written for each request id. It keeps every
 * entry until the process ends and has no cap, which is fine for this local, undeployed app; a
 * real app writes to a store with its own retention.
 */
export function memoryAuditLog(): AuditLog & {
  readonly trails: ReadonlyMap<string, readonly AuditEntry[]>;
  readonly closed: boolean;
} {
  const trails = new Map<string, readonly AuditEntry[]>();
  let closed = false;
  return {
    trails,
    get closed() {
      return closed;
    },
    write(requestId, entries) {
      trails.set(requestId, [...(trails.get(requestId) ?? []), ...entries]);
    },
    close() {
      closed = true;
    },
  };
}

/** The trail of one request. `flush()` writes its entries to the log once. */
export function auditTrail(requestId: string, log: AuditLog): AuditTrail {
  const entries: AuditEntry[] = [];
  return {
    record(action) {
      const id = scopeMetadata()?.requestId;
      entries.push(
        Object.freeze({ action, seenRequestId: id === undefined ? undefined : String(id) }),
      );
    },
    flush() {
      log.write(requestId, entries);
    },
  };
}

/** Adds `auditLog` and closes it at shutdown. Tests pass their own provider instead. */
export const auditLogProvider = defineProvider({
  name: "auditLog",
  // Async on purpose: a real log opens a connection here (spec 0008, AC-13).
  async setup() {
    const auditLog: AuditLog = memoryAuditLog();
    return { provide: { auditLog }, stop: () => auditLog.close() };
  },
});

export const AuditTrailToken = token<AuditTrail>()("auditTrail");
