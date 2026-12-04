import { describe, expect, test } from "bun:test";
import manifest from "../../package.json";
import { MIN_BUN_VERSION, assertSupportedRuntime, unsupportedRuntimeReason } from "./runtime.ts";

// Spec 0001, "Bun version floor".

describe("MIN_BUN_VERSION", () => {
  test("is the floor named by spec 0001", () => {
    expect(MIN_BUN_VERSION).toBe("1.4.5");
  });

  test("matches the engines.bun floor in the ala-js manifest", () => {
    expect(manifest.engines.bun).toBe(`>=${MIN_BUN_VERSION}`);
  });
});

describe("unsupportedRuntimeReason", () => {
  test("accepts the floor version", () => {
    expect(unsupportedRuntimeReason("1.4.5")).toBeUndefined();
  });

  test.each(["1.4.6", "1.5.0", "2.0.0"])("accepts a newer Bun (%s)", (version) => {
    expect(unsupportedRuntimeReason(version)).toBeUndefined();
  });

  test("rejects an older Bun with an upgrade hint", () => {
    expect(unsupportedRuntimeReason("1.4.4")).toBe(
      'Ala needs Bun 1.4.5 or newer. Found Bun 1.4.4. Run "bun upgrade".',
    );
  });

  test.each(["1.3.9", "1.0.0", "0.8.1"])("rejects an older Bun (%s) and names it", (version) => {
    expect(unsupportedRuntimeReason(version)).toBe(
      `Ala needs Bun 1.4.5 or newer. Found Bun ${version}. Run "bun upgrade".`,
    );
  });

  test("rejects a runtime that is not Bun", () => {
    expect(unsupportedRuntimeReason(undefined)).toBe(
      "Ala runs on Bun 1.4.5 or newer. This runtime is not Bun.",
    );
  });
});

describe("assertSupportedRuntime", () => {
  // The throw path is covered through unsupportedRuntimeReason above:
  // `globalThis.Bun` and `Bun.version` are not configurable, so a test cannot fake an old Bun.
  test("does not throw on the Bun running this suite", () => {
    expect(() => assertSupportedRuntime()).not.toThrow();
  });
});
