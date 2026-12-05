// The command: output format and exit codes 0, 1, and 2 (spec 0002, AC-4 and AC-5).

import { describe, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { json, makeWorkspace } from "./boundaries/fixture.ts";

const COMMAND = join(import.meta.dir, "check-boundaries.ts");

async function run(args: string[]) {
  const proc = Bun.spawn([process.execPath, COMMAND, ...args], { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { stdout, stderr, exitCode };
}

async function runOn(changes: Record<string, string | null>) {
  const root = await makeWorkspace(changes);
  try {
    return await run([root]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

describe("bun run boundaries", () => {
  test("passes on this repository and prints how many files it read", async () => {
    const { stdout, exitCode } = await run([]);
    expect(exitCode).toBe(0);
    expect(stdout).toMatch(/^No boundary violations in \d+ files\.\n$/);
  });

  test("exits 0 on a clean workspace", async () => {
    const { stdout, exitCode } = await runOn({});
    expect(stdout).toBe("No boundary violations in 6 files.\n");
    expect(exitCode).toBe(0);
  });

  test("exits 1 and prints file:line rule N: message for an elysia import (AC-5)", async () => {
    const { stdout, exitCode } = await runOn({
      "packages/ala-js/src/core/core.ts": 'export const core = 1;\n\nimport "elysia";\n',
    });
    expect(stdout).toBe(
      [
        'packages/ala-js/src/core/core.ts:3 rule 2: imports "elysia". ala-js may import only relative paths, bun, bun:*, and node:* modules.',
        "1 boundary violation in 6 files.",
        "",
      ].join("\n"),
    );
    expect(exitCode).toBe(1);
  });

  test("says violations for more than one", async () => {
    const { stdout, exitCode } = await runOn({
      "packages/ala-js/src/core/core.ts": 'import "a";\nimport "b";\nexport const core = 1;\n',
    });
    expect(stdout).toEndWith("2 boundary violations in 6 files.\n");
    expect(exitCode).toBe(1);
  });

  test("exits 2 on a malformed manifest, never a silent pass", async () => {
    const { stderr, exitCode } = await runOn({ "packages/ala-js/package.json": "{ not json" });
    expect(stderr).toContain("malformed manifest packages/ala-js/package.json");
    expect(exitCode).toBe(2);
  });

  test("exits 2 and names the file when the scanner is confused", async () => {
    const { stderr, exitCode } = await runOn({
      "packages/ala-js/src/core/core.ts": 'export const core = "open;\n',
    });
    expect(stderr).toContain("cannot scan packages/ala-js/src/core/core.ts");
    expect(exitCode).toBe(2);
  });

  test("exits 2 when there is nothing to check, never a silent pass", async () => {
    const noWorkspaces = await runOn({ "package.json": json({ private: true }) });
    expect(noWorkspaces.stderr).toContain("lists no workspaces");
    expect(noWorkspaces.exitCode).toBe(2);
    const noAlaJs = await runOn({ "packages/ala-js/package.json": null });
    expect(noAlaJs.stderr).toContain("no workspace package at packages/ala-js");
    expect(noAlaJs.exitCode).toBe(2);
  });

  test("exits 2 when the workspaces field is malformed", async () => {
    const { exitCode } = await runOn({ "package.json": json({ workspaces: [1] }) });
    expect(exitCode).toBe(2);
  });
});
