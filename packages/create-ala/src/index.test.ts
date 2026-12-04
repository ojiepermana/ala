import { expect, test } from "bun:test";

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
