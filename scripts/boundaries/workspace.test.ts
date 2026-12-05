import { describe, expect, test } from "bun:test";
import { chmod, rm } from "node:fs/promises";
import { join } from "node:path";
import { formatResult } from "./check.ts";
import { check, json, makeWorkspace, readme } from "./fixture.ts";
import { CheckError, folderOf, isTestFile, parseReadme, readWorkspace } from "./workspace.ts";

describe("parseReadme", () => {
  test("reads an exact Tier line for 0 to 3 only", () => {
    expect(parseReadme("r.md", "Tier: 0\n").tier).toBe(0);
    expect(parseReadme("r.md", "Tier: 3\n").tier).toBe(3);
    for (const first of ["Tier: 4", "Tier: 1 ", "Tier:1", "tier: 1", "", "# Tier: 1"]) {
      expect(parseReadme("r.md", `${first}\n`).tier).toBeNull();
    }
    expect(parseReadme("r.md", "# core\nTier: 1\n").tier).toBeNull();
  });

  test("reads level two headings with their line numbers, exact titles only", () => {
    const parsed = parseReadme("r.md", "# Title\n## Responsibility\n### Contracts\n##Public API\n");
    expect([...parsed.headings]).toEqual([["Responsibility", 2]]);
  });

  test("reads the first code span of each - or * bullet under Dependencies", () => {
    const text = [
      "## Dependencies",
      "",
      "- `core`: the kernel, see `events` too.",
      "* `events`",
      "  - `queue` nested",
      "- plain bullet without a span",
      "Not a bullet with `cache`.",
      "## Contracts",
      "- `storage`",
    ].join("\n");
    expect([...parseReadme("r.md", text).dependencies]).toEqual(["core", "events", "queue"]);
  });

  test("ignores bullets and headings inside fenced code", () => {
    const text = ["## Dependencies", "```md", "- `core`", "## Contracts", "```", "- `events`"].join(
      "\n",
    );
    const parsed = parseReadme("r.md", text);
    expect([...parsed.dependencies]).toEqual(["events"]);
    expect(parsed.headings.has("Contracts")).toBe(false);
  });

  test("handles Windows line endings", () => {
    const parsed = parseReadme("r.md", "Tier: 2\r\n## Dependencies\r\n- `core`\r\n");
    expect(parsed.tier).toBe(2);
    expect(parsed.headings.get("Dependencies")).toBe(2);
    expect([...parsed.dependencies]).toEqual(["core"]);
  });

  test("detects the exact line that marks a package running outside the Bun server", () => {
    expect(parseReadme("r.md", "Runs outside the Bun server.\n").runsOutsideServer).toBe(true);
    expect(parseReadme("r.md", "It runs outside the Bun server.\n").runsOutsideServer).toBe(false);
  });
});

describe("isTestFile and folderOf", () => {
  test("a test file is *.test.ts anywhere, or any file under the package tests folder", () => {
    expect(isTestFile("apps/web", "apps/web/src/a.test.ts")).toBe(true);
    expect(isTestFile("apps/web", "apps/web/tests/helper.ts")).toBe(true);
    expect(isTestFile("apps/web", "apps/web/src/tests/helper.ts")).toBe(false);
    expect(isTestFile("apps/web", "apps/web/src/fixture.ts")).toBe(false);
  });

  test("a folder is the first segment under packages/ala-js/src", () => {
    expect(folderOf("packages/ala-js/src/core/runtime.ts")).toBe("core");
    expect(folderOf("packages/ala-js/src/core/deep/x.ts")).toBe("core");
    expect(folderOf("packages/ala-js/src/index.ts")).toBeNull();
    expect(folderOf("packages/ala-js/package.json")).toBeNull();
    expect(folderOf("packages/create-ala/src/core/x.ts")).toBeNull();
  });
});

describe("readWorkspace", () => {
  test("reads the object form of workspaces and adds templates/* when the folder exists", async () => {
    const root = await makeWorkspace({
      "package.json": json({ private: true, workspaces: { packages: ["packages/*"] } }),
      "templates/basic/package.json": json({ name: "basic", private: true }),
      "templates/basic/src/main.ts": 'import "ala-js";\n',
    });
    try {
      const workspace = await readWorkspace(root);
      expect(workspace.packages.map((pkg) => [pkg.dir, pkg.kind])).toEqual([
        ["packages/ala-js", "ala-js"],
        ["templates/basic", "app"],
      ]);
      expect([...workspace.folders.keys()]).toEqual(["core", "testing"]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("a folder with no .ts file does not count", async () => {
    const root = await makeWorkspace({ "packages/ala-js/src/empty/README.md": "notes\n" });
    try {
      expect((await readWorkspace(root)).folders.has("empty")).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("a root manifest that is not an object is a CheckError", async () => {
    const root = await makeWorkspace({ "package.json": "[1, 2]\n" });
    try {
      await expect(readWorkspace(root)).rejects.toThrow(CheckError);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test.skipIf(process.getuid?.() === 0)("an unreadable source file is a CheckError", async () => {
    const root = await makeWorkspace();
    const file = join(root, "packages/ala-js/src/core/core.ts");
    await chmod(file, 0o000);
    try {
      await expect(readWorkspace(root)).rejects.toThrow(
        "cannot read packages/ala-js/src/core/core.ts",
      );
    } finally {
      await chmod(file, 0o644);
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("formatResult", () => {
  test("uses the singular for one file and one violation", () => {
    expect(formatResult({ filesRead: 1, violations: [] })).toEqual([
      "No boundary violations in 1 file.",
    ]);
    expect(
      formatResult({
        filesRead: 1,
        violations: [{ rule: 13, file: "a.ts", line: 4, message: "m." }],
      }),
    ).toEqual(["a.ts:4 rule 13: m.", "1 boundary violation in 1 file."]);
  });
});

describe("rule edges", () => {
  test("an add on importing its own @ala-js name is not a rule 19 finding", async () => {
    const result = await check({
      "adapters/a/package.json": json({
        name: "@ala-js/a",
        private: true,
        peerDependencies: { "ala-js": "workspace:^" },
        devDependencies: { "ala-js": "workspace:*" },
      }),
      "adapters/a/src/index.ts": 'import "@ala-js/a/sub";\n',
    });
    expect(result.violations).toEqual([]);
  });

  test("ala-js may re-export through export * from relative paths only", async () => {
    const result = await check({
      "packages/ala-js/src/core/core.ts": 'export * from "elysia";\nexport const core = 1;\n',
    });
    expect(result.violations.map((v) => [v.rule, v.line])).toEqual([[2, 1]]);
  });

  test("a type only import across tiers still counts for rule 3", async () => {
    const result = await check({
      "packages/ala-js/src/queue/README.md": readme({ tier: 2 }),
      "packages/ala-js/src/queue/index.ts": "export type Queue = 2;\n",
      "packages/ala-js/src/core/README.md": readme({ tier: 1, dependencies: ["queue"] }),
      "packages/ala-js/src/core/core.ts":
        'import type { Queue } from "../queue/index.ts";\nexport const core: Queue = 2;\n',
    });
    expect(result.violations.map((v) => v.rule)).toEqual([3]);
  });
});
