import { expect, test } from "bun:test";
import manifest from "../package.json";
import * as ala from "./index.ts";

// Spec 0001 and spec 0004: the root export exposes the runtime floor API plus
// createApp, defineModule, and serve; spec 0008 adds bootApp and defineProvider.
// The reason function stays internal.
test("the root export exposes exactly the floor API and the app functions", () => {
  expect(Object.keys(ala).toSorted()).toEqual([
    "MIN_BUN_VERSION",
    "assertSupportedRuntime",
    "bootApp",
    "createApp",
    "defineModule",
    "defineProvider",
    "serve",
  ]);
  expect(ala.MIN_BUN_VERSION).toBe("1.4.5");
  expect(typeof ala.assertSupportedRuntime).toBe("function");
});

// Spec 0004, AC-14: ala-js still has no runtime dependency, and routing is a
// public subpath.
test("the manifest has no runtime dependencies and exports ./routing", () => {
  expect("dependencies" in manifest).toBe(false);
  expect(Object.keys(manifest.exports["./routing"])).toEqual(["@ala-js/source", "types", "bun"]);
});

// Spec 0005, AC-14: the container is its own public subpath, and the root
// export does not export it again.
test("./container is a public subpath with the same three conditions", () => {
  expect(manifest.exports["./container"]).toEqual({
    "@ala-js/source": "./src/container/index.ts",
    types: "./dist/container/index.d.ts",
    bun: "./src/container/index.ts",
  });
});
