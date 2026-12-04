/** The oldest Bun version Ala supports. It rises only through an update to spec 0001. */
export const MIN_BUN_VERSION = "1.4.5";

/**
 * Explains why a runtime cannot run Ala, or returns `undefined` when it can.
 *
 * Internal: not exported from `core/index.ts`. Taking the version as a required
 * argument (not a default) lets a test pass `undefined` to mean "not Bun".
 */
export function unsupportedRuntimeReason(version: string | undefined): string | undefined {
  if (version === undefined) {
    return `Ala runs on Bun ${MIN_BUN_VERSION} or newer. This runtime is not Bun.`;
  }
  if (Bun.semver.satisfies(version, `>=${MIN_BUN_VERSION}`)) {
    return undefined;
  }
  return `Ala needs Bun ${MIN_BUN_VERSION} or newer. Found Bun ${version}. Run "bun upgrade".`;
}

/** Throws when the current runtime is not Bun or is older than {@link MIN_BUN_VERSION}. */
export function assertSupportedRuntime(): void {
  const reason = unsupportedRuntimeReason(globalThis.Bun?.version);
  if (reason !== undefined) {
    throw new Error(reason);
  }
}
