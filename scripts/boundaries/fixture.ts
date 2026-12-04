// Test helper: builds a small workspace in a temp folder (spec 0002, AC-6).
//
// The base workspace passes every rule. A test overrides or removes files to
// break one rule, then runs the check on that folder.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkBoundaries, type CheckResult } from "./check.ts";

const HEADINGS = [
  "Responsibility",
  "Public API",
  "Dependencies",
  "Contracts",
  "Testing requirements",
  "Compatibility policy",
];

/** A README with the six package facts, and an optional tier and Dependencies list. */
export function readme(options: { tier?: number; dependencies?: string[]; extra?: string } = {}) {
  const lines: string[] = [];
  if (options.tier !== undefined) lines.push(`Tier: ${options.tier}`, "");
  lines.push("# fixture", "");
  if (options.extra !== undefined) lines.push(options.extra, "");
  for (const heading of HEADINGS) {
    lines.push(`## ${heading}`, "");
    if (heading === "Dependencies") {
      const dependencies = options.dependencies ?? [];
      if (dependencies.length === 0) lines.push("None.");
      for (const name of dependencies) lines.push(`- \`${name}\`: used for testing.`);
    } else {
      lines.push("Text.");
    }
    lines.push("");
  }
  return lines.join("\n");
}

export const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

/** The base workspace: ala-js with a tier 1 core folder and a testing folder. */
export const BASE: Record<string, string> = {
  "package.json": json({
    name: "fixture-workspace",
    private: true,
    workspaces: ["packages/*", "adapters/*", "integrations/*", "apps/*"],
  }),
  "packages/ala-js/package.json": json({
    name: "ala-js",
    exports: { ".": "./src/index.ts", "./testing": "./src/testing/index.ts" },
  }),
  "packages/ala-js/README.md": readme(),
  "packages/ala-js/src/index.ts": 'export { core } from "./core/index.ts";\n',
  "packages/ala-js/src/index.test.ts":
    'import { expect, test } from "bun:test";\nimport { core } from "./index.ts";\ntest("x", () => expect(core).toBe(1));\n',
  "packages/ala-js/src/core/README.md": readme({ tier: 1 }),
  "packages/ala-js/src/core/index.ts": 'export { core } from "./core.ts";\n',
  "packages/ala-js/src/core/core.ts": "export const core = 1;\n",
  "packages/ala-js/src/core/core.test.ts":
    'import { test } from "bun:test";\nimport manifest from "../../package.json";\nimport { fake } from "../testing/index.ts";\ntest("x", () => void [manifest, fake]);\n',
  "packages/ala-js/src/testing/README.md": readme({ tier: 3, dependencies: ["core"] }),
  "packages/ala-js/src/testing/index.ts":
    'import { core } from "../core/index.ts";\nexport const fake = core;\n',
};

/** Writes BASE plus `changes` (null removes a file) into a new temp folder. */
export async function makeWorkspace(changes: Record<string, string | null> = {}): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "ala-boundaries-"));
  const files: Record<string, string | null> = { ...BASE, ...changes };
  for (const [path, text] of Object.entries(files)) {
    if (text !== null) await Bun.write(join(root, path), text);
  }
  return root;
}

/** Builds a workspace, runs the check on it, and removes the folder. */
export async function check(changes: Record<string, string | null> = {}): Promise<CheckResult> {
  const root = await makeWorkspace(changes);
  try {
    return await checkBoundaries(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

/** The rule numbers in a result, sorted and without repeats. */
export const rulesOf = (result: CheckResult) =>
  [...new Set(result.violations.map((v) => v.rule))].toSorted((a, b) => a - b);
