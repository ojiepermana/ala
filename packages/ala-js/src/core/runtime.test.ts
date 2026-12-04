import { describe, expect, test } from "bun:test";
import { unsupportedRuntimeReason } from "./runtime.ts";

describe("unsupportedRuntimeReason", () => {
  test("accepts the floor version", () => {
    expect(unsupportedRuntimeReason("1.4.5")).toBeUndefined();
  });

  test("rejects an older Bun with an upgrade hint", () => {
    expect(unsupportedRuntimeReason("1.4.4")).toBe(
      'Ala needs Bun 1.4.5 or newer. Found Bun 1.4.4. Run "bun upgrade".',
    );
  });

  test("rejects a runtime that is not Bun", () => {
    expect(unsupportedRuntimeReason(undefined)).toBe(
      "Ala runs on Bun 1.4.5 or newer. This runtime is not Bun.",
    );
  });
});
