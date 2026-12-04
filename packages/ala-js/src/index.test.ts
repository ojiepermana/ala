import { expect, test } from "bun:test";
import * as ala from "./index.ts";

// Spec 0001: the root export exposes MIN_BUN_VERSION and assertSupportedRuntime only.
// The reason function stays internal.
test("the root export exposes exactly the runtime floor API", () => {
  expect(Object.keys(ala).toSorted()).toEqual(["MIN_BUN_VERSION", "assertSupportedRuntime"]);
  expect(ala.MIN_BUN_VERSION).toBe("1.4.5");
  expect(typeof ala.assertSupportedRuntime).toBe("function");
});
