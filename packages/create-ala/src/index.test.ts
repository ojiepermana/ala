import { expect, test } from "bun:test";
import { stat } from "node:fs/promises";
import manifest from "../package.json";

// Spec 0001, "First scaffold": the create-ala stub prints a notice and exits with code 1.
test("the create-ala stub prints the not released notice and exits 1", async () => {
  const proc = Bun.spawn([process.execPath, `${import.meta.dir}/index.ts`, "my-app"], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, exitCode] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);

  expect(stdout.trim()).toBe(
    "Ala is not released yet. Follow https://github.com/ojiepermana/ala for news.",
  );
  expect(exitCode).toBe(1);
});

test("the create-ala bin starts with a bun shebang", async () => {
  const source = await Bun.file(`${import.meta.dir}/index.ts`).text();
  expect(source.startsWith("#!/usr/bin/env bun\n")).toBe(true);
});

test("the create-ala bin is executable", async () => {
  const { mode } = await stat(`${import.meta.dir}/index.ts`);
  expect(mode & 0o111).not.toBe(0);
});

// create-ala never imports ala-js, so the floor is written out here. Keep it in step with
// MIN_BUN_VERSION in packages/ala-js/src/core/runtime.ts (spec 0001, "Bun version floor").
test("declares the same Bun floor as ala-js", () => {
  expect(manifest.engines.bun).toBe(">=1.4.5");
});
