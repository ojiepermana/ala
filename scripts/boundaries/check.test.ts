// One temp workspace per case: each automated rule has a failing case that
// expects its number and a passing case (spec 0002, AC-6).

import { describe, expect, test } from "bun:test";
import { check, json, readme, rulesOf } from "./fixture.ts";

const SRC = "packages/ala-js/src";

/** A folder with a README, an index.ts, and optional extra files. */
function folder(name: string, tier: number, index: string, dependencies: string[] = []) {
  return {
    [`${SRC}/${name}/README.md`]: readme({ tier, dependencies }),
    [`${SRC}/${name}/index.ts`]: index,
  };
}

/** An add on package with a correct manifest. */
function addon(dir: string, name: string, index: string, dependencies: string[] = []) {
  return {
    [`${dir}/package.json`]: json({
      name,
      private: true,
      peerDependencies: { "ala-js": "workspace:^" },
      devDependencies: { "ala-js": "workspace:*" },
    }),
    [`${dir}/README.md`]: readme({ dependencies }),
    [`${dir}/src/index.ts`]: index,
  };
}

/** Two folders that import each other; the first import is passed in. */
const cycle = (secondImport: string) => ({
  ...folder("events", 1, secondImport, ["queue"]),
  ...folder(
    "queue",
    1,
    'import { events } from "../events/index.ts";\nexport const queue = events;\n',
    ["events"],
  ),
});

/** An app or template package with one source file. */
const app = (dir: string, source: string) => ({
  [`${dir}/package.json`]: json({ name: dir.replace("/", "-"), private: true }),
  [`${dir}/src/main.ts`]: source,
});

test("the base workspace passes every rule", async () => {
  const result = await check();
  expect(result.violations).toEqual([]);
  expect(result.filesRead).toBe(6);
});

describe("rule 1: ala-js has no runtime dependencies", () => {
  test("fails on dependencies, peerDependencies, or optionalDependencies", async () => {
    for (const key of ["dependencies", "peerDependencies", "optionalDependencies"]) {
      const result = await check({
        "packages/ala-js/package.json": json({ name: "ala-js", [key]: { x: "1.0.0" } }),
      });
      expect(rulesOf(result)).toEqual([1]);
      expect(result.violations[0]).toMatchObject({ file: "packages/ala-js/package.json", line: 3 });
    }
  });

  test("passes on empty dependency maps", async () => {
    const result = await check({
      "packages/ala-js/package.json": json({ name: "ala-js", dependencies: {} }),
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 2: ala-js imports only relative paths, bun, bun:*, and node:*", () => {
  test("fails on elysia and @ala-js/elysia, the forbidden adapter import (AC-5)", async () => {
    const result = await check({
      [`${SRC}/core/core.ts`]:
        'import { Elysia } from "elysia";\nimport type { Plugin } from "@ala-js/elysia";\nexport const core = 1;\n',
    });
    expect(result.violations).toEqual([
      {
        rule: 2,
        file: `${SRC}/core/core.ts`,
        line: 1,
        message:
          'imports "elysia". ala-js may import only relative paths, bun, bun:*, and node:* modules.',
      },
      {
        rule: 2,
        file: `${SRC}/core/core.ts`,
        line: 2,
        message:
          'imports "@ala-js/elysia". ala-js may import only relative paths, bun, bun:*, and node:* modules.',
      },
    ]);
  });

  test("fails on bare Node names, # imports, absolute paths, and URLs", async () => {
    const result = await check({
      [`${SRC}/core/core.ts`]: [
        'import fs from "fs";',
        'import x from "#internal";',
        'import y from "/abs/path.ts";',
        'import z from "https://example.com/mod.ts";',
        "export const core = 1;",
      ].join("\n"),
    });
    expect(result.violations.map((v) => [v.rule, v.line])).toEqual([
      [2, 1],
      [2, 2],
      [2, 3],
      [2, 4],
    ]);
  });

  test("fails on a relative path that leaves packages/ala-js", async () => {
    const result = await check({
      [`${SRC}/core/core.ts`]: 'import x from "../../../other/x.ts";\nexport const core = 1;\n',
    });
    expect(rulesOf(result)).toEqual([2]);
  });

  test("passes bun, bun:*, node:*, and relative paths inside the package", async () => {
    const result = await check({
      [`${SRC}/core/core.ts`]: [
        'import { $ } from "bun";',
        'import { Database } from "bun:sqlite";',
        'import { join } from "node:path";',
        'import manifest from "../../package.json";',
        "export const core = [$, Database, join, manifest];",
      ].join("\n"),
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 3: a folder imports only its own tier or lower", () => {
  test("fails when a tier 1 folder imports a tier 2 folder", async () => {
    const result = await check({
      ...folder("queue", 2, "export const queue = 2;\n"),
      [`${SRC}/core/README.md`]: readme({ tier: 1, dependencies: ["queue"] }),
      [`${SRC}/core/core.ts`]:
        'import { queue } from "../queue/index.ts";\nexport const core = queue;\n',
    });
    expect(rulesOf(result)).toEqual([3]);
    expect(result.violations[0]?.message).toContain(
      "folder core (tier 1) imports folder queue (tier 2)",
    );
  });

  test("passes when a tier 2 folder imports a tier 1 folder", async () => {
    const result = await check({
      ...folder(
        "queue",
        2,
        'import { core } from "../core/index.ts";\nexport const queue = core;\n',
        ["core"],
      ),
    });
    expect(result.violations).toEqual([]);
  });

  test("is skipped when a tier is missing, which rule 23 reports", async () => {
    const result = await check({
      [`${SRC}/queue/README.md`]: readme(),
      [`${SRC}/queue/index.ts`]: "export const queue = 2;\n",
      [`${SRC}/core/README.md`]: readme({ tier: 1, dependencies: ["queue"] }),
      [`${SRC}/core/core.ts`]:
        'import { queue } from "../queue/index.ts";\nexport const core = queue;\n',
    });
    expect(rulesOf(result)).toEqual([23]);
  });
});

describe("rule 4: another folder only through its index.ts, listed in the README", () => {
  test("fails on an import that skips the folder's index.ts", async () => {
    const result = await check({
      ...folder("events", 1, 'export { events } from "./events.ts";\n'),
      [`${SRC}/events/events.ts`]: "export const events = 1;\n",
      [`${SRC}/core/README.md`]: readme({ tier: 1, dependencies: ["events"] }),
      [`${SRC}/core/core.ts`]:
        'import { events } from "../events/events.ts";\nexport const core = events;\n',
    });
    expect(rulesOf(result)).toEqual([4]);
    expect(result.violations[0]?.message).toContain("only through its index.ts");
  });

  test("fails when the assembly point skips a folder's index.ts", async () => {
    const result = await check({
      [`${SRC}/index.ts`]: 'export { core } from "./core/core.ts";\n',
    });
    expect(rulesOf(result)).toEqual([4]);
  });

  test("fails when the README does not list the imported folder", async () => {
    const result = await check({
      ...folder("events", 1, "export const events = 1;\n"),
      [`${SRC}/core/core.ts`]:
        'import { events } from "../events/index.ts";\nexport const core = events;\n',
    });
    expect(rulesOf(result)).toEqual([4]);
    expect(result.violations[0]?.message).toContain("does not list under Dependencies");
  });

  test("a bullet listed inside a fenced code block does not count", async () => {
    const fenced = readme({ tier: 1, extra: "" }).replace(
      "## Dependencies\n\nNone.",
      "## Dependencies\n\n```\n- `events`\n```",
    );
    const result = await check({
      ...folder("events", 1, "export const events = 1;\n"),
      [`${SRC}/core/README.md`]: fenced,
      [`${SRC}/core/core.ts`]:
        'import { events } from "../events/index.ts";\nexport const core = events;\n',
    });
    expect(rulesOf(result)).toEqual([4]);
  });

  test("an import without .ts is reported under rule 13 only", async () => {
    const result = await check({
      ...folder("events", 1, "export const events = 1;\n"),
      [`${SRC}/core/README.md`]: readme({ tier: 1, dependencies: ["events"] }),
      [`${SRC}/core/core.ts`]: 'import { events } from "../events";\nexport const core = events;\n',
    });
    expect(rulesOf(result)).toEqual([13]);
  });

  test("passes through index.ts with the folder listed", async () => {
    const result = await check({
      ...folder("events", 1, "export const events = 1;\n"),
      [`${SRC}/core/README.md`]: readme({ tier: 1, dependencies: ["events"] }),
      [`${SRC}/core/core.ts`]:
        'import { events } from "../events/index.ts";\nexport const core = events;\n',
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 5: no cycle between folders", () => {
  test("fails on a two folder cycle, reported once from the first folder", async () => {
    const result = await check(
      cycle('import { queue } from "../queue/index.ts";\nexport const events = queue;\n'),
    );
    expect(result.violations).toEqual([
      {
        rule: 5,
        file: `${SRC}/events/index.ts`,
        line: 1,
        message: "folder cycle: events -> queue -> events.",
      },
    ]);
  });

  test("a cycle made only of import type still fails", async () => {
    const result = await check(
      cycle(
        'import type { queue } from "../queue/index.ts";\nexport const events = 1 as unknown as typeof queue;\n',
      ),
    );
    expect(rulesOf(result)).toEqual([5]);
  });

  test("a three folder cycle is written from its alphabetically first folder", async () => {
    const result = await check({
      ...folder("a", 1, 'import "../b/index.ts";\n', ["b"]),
      ...folder("b", 1, 'import "../c/index.ts";\n', ["c"]),
      ...folder("c", 1, 'import "../a/index.ts";\n', ["a"]),
    });
    expect(result.violations.map((v) => v.message)).toEqual(["folder cycle: a -> b -> c -> a."]);
  });

  test("a test file importing back does not make a cycle", async () => {
    const result = await check({
      ...folder("events", 1, "export const events = 1;\n"),
      ...folder(
        "queue",
        1,
        'import { events } from "../events/index.ts";\nexport const queue = events;\n',
        ["events"],
      ),
      [`${SRC}/events/events.test.ts`]: 'import { queue } from "../queue/index.ts";\nvoid queue;\n',
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 6: a tier 0 folder imports no other folder", () => {
  test("a tier 0 folder importing a tier 1 folder breaks rule 3 and rule 6", async () => {
    const result = await check({
      ...folder("ids", 0, 'import { core } from "../core/index.ts";\nexport const ids = core;\n', [
        "core",
      ]),
    });
    expect(result.violations.map((v) => v.rule)).toEqual([3, 6]);
  });

  test("fails when tier 0 imports another tier 0 folder", async () => {
    const result = await check({
      ...folder("errors", 0, "export const errors = 0;\n"),
      ...folder(
        "ids",
        0,
        'import { errors } from "../errors/index.ts";\nexport const ids = errors;\n',
        ["errors"],
      ),
    });
    expect(rulesOf(result)).toEqual([6]);
  });

  test("passes when tier 0 imports only its own files", async () => {
    const result = await check({
      ...folder("errors", 0, 'export { errors } from "./errors.ts";\n'),
      [`${SRC}/errors/errors.ts`]: "export const errors = 0;\n",
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 7: only cli and testing import cli or testing", () => {
  test("fails when a regular folder imports testing", async () => {
    const result = await check({
      ...folder(
        "queue",
        3,
        'import { fake } from "../testing/index.ts";\nexport const queue = fake;\n',
        ["testing"],
      ),
    });
    expect(rulesOf(result)).toEqual([7]);
  });

  test("fails when a regular folder imports cli", async () => {
    const result = await check({
      ...folder("cli", 3, "export const cli = 3;\n"),
      ...folder("queue", 3, 'import { cli } from "../cli/index.ts";\nexport const queue = cli;\n', [
        "cli",
      ]),
    });
    expect(rulesOf(result)).toEqual([7]);
  });

  test("passes for test files, and for testing importing cli", async () => {
    const result = await check({
      ...folder("cli", 3, "export const cli = 3;\n"),
      [`${SRC}/testing/README.md`]: readme({ tier: 3, dependencies: ["core", "cli"] }),
      [`${SRC}/testing/index.ts`]:
        'import { core } from "../core/index.ts";\nimport { cli } from "../cli/index.ts";\nexport const fake = [core, cli];\n',
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 8: the assembly point", () => {
  test("fails when it imports a folder above tier 1", async () => {
    const result = await check({
      ...folder("queue", 2, "export const queue = 2;\n"),
      [`${SRC}/index.ts`]:
        'export { core } from "./core/index.ts";\nexport { queue } from "./queue/index.ts";\n',
    });
    expect(result.violations.map((v) => [v.rule, v.line])).toEqual([[8, 2]]);
  });

  test("fails when a folder imports src/index.ts", async () => {
    const result = await check({
      [`${SRC}/core/core.ts`]: 'import * as root from "../index.ts";\nexport const core = root;\n',
    });
    expect(rulesOf(result)).toEqual([8]);
  });

  test("fails on another file directly in src", async () => {
    const result = await check({ [`${SRC}/helpers.ts`]: "export const help = 1;\n" });
    expect(result.violations).toEqual([
      {
        rule: 8,
        file: `${SRC}/helpers.ts`,
        line: 1,
        message:
          "sits directly in src. Only index.ts and test files belong there; put it in a folder.",
      },
    ]);
  });

  test("passes tier 0 and 1 imports and test files in src", async () => {
    const result = await check({
      ...folder("errors", 0, "export const errors = 0;\n"),
      [`${SRC}/index.ts`]:
        'export { core } from "./core/index.ts";\nexport { errors } from "./errors/index.ts";\n',
      [`${SRC}/extra.test.ts`]: 'import { test } from "bun:test";\ntest("x", () => {});\n',
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 13: relative imports end in .ts or .json", () => {
  test("fails on an extensionless or .js relative import in any package", async () => {
    const result = await check({
      [`${SRC}/core/core.ts`]:
        'import x from "./x";\nimport y from "./y.js";\nexport const core = 1;\n',
      "apps/web/package.json": json({ name: "web", private: true }),
      "apps/web/src/main.ts": 'import z from "./z";\n',
    });
    expect(result.violations.map((v) => [v.rule, v.file, v.line])).toEqual([
      [13, "apps/web/src/main.ts", 1],
      [13, `${SRC}/core/core.ts`, 1],
      [13, `${SRC}/core/core.ts`, 2],
    ]);
  });

  test("passes .ts and .json", async () => {
    const result = await check({
      [`${SRC}/core/core.ts`]:
        'import "./other.ts";\nimport data from "../../package.json";\nexport const core = data;\n',
      [`${SRC}/core/other.ts`]: "export {};\n",
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 15: add ons take ala-js as a workspace peer and dev dependency", () => {
  test("fails when the peer or dev dependency is missing or written differently", async () => {
    const result = await check({
      "adapters/redis/package.json": json({
        name: "@ala-js/redis",
        private: true,
        peerDependencies: { "ala-js": "^0.1.0" },
      }),
      "adapters/redis/README.md": readme(),
      "adapters/redis/src/index.ts": "export {};\n",
    });
    expect(result.violations.map((v) => [v.rule, v.line])).toEqual([
      [15, 1],
      [15, 4],
    ]);
  });

  test("passes the right specifiers", async () => {
    const result = await check(addon("adapters/redis", "@ala-js/redis", "export {};\n"));
    expect(result.violations).toEqual([]);
  });

  test("is skipped for a package that runs outside the Bun server", async () => {
    const result = await check({
      "integrations/angular/package.json": json({ name: "@ala-js/angular", private: true }),
      "integrations/angular/README.md": readme({ extra: "Runs outside the Bun server." }),
      "integrations/angular/src/index.ts": "export {};\n",
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 17: add ons use ala-js only through its exports", () => {
  test("fails on a relative path into ala-js or another package", async () => {
    const result = await check(
      addon("adapters/redis", "@ala-js/redis", 'import "../../../packages/ala-js/src/index.ts";\n'),
    );
    expect(rulesOf(result)).toEqual([17]);
  });

  test("fails on an ala-js subpath that is not in the exports map", async () => {
    const result = await check(
      addon("adapters/redis", "@ala-js/redis", 'import { x } from "ala-js/internal";\nvoid x;\n'),
    );
    expect(rulesOf(result)).toEqual([17]);
  });

  test("passes ala-js and its exported subpaths", async () => {
    const result = await check(
      addon(
        "adapters/redis",
        "@ala-js/redis",
        'import { core } from "ala-js";\nimport { fake } from "ala-js/testing";\nvoid [core, fake];\n',
      ),
    );
    expect(result.violations).toEqual([]);
  });
});

describe("rule 19: add on imports are listed and acyclic", () => {
  test("fails when an @ala-js/* import is not listed in the README", async () => {
    const result = await check({
      ...addon("adapters/a", "@ala-js/a", "export {};\n"),
      ...addon("adapters/b", "@ala-js/b", 'import "@ala-js/a";\n'),
    });
    expect(rulesOf(result)).toEqual([19]);
    expect(result.violations[0]?.message).toContain("does not list @ala-js/a");
  });

  test("fails when two add ons import each other", async () => {
    const result = await check({
      ...addon("adapters/a", "@ala-js/a", 'import "@ala-js/b";\n', ["@ala-js/b"]),
      ...addon("integrations/b", "@ala-js/b", 'import "@ala-js/a/sub";\n', ["@ala-js/a"]),
    });
    expect(result.violations).toEqual([
      {
        rule: 19,
        file: "adapters/a/src/index.ts",
        line: 1,
        message: "add on cycle: @ala-js/a -> @ala-js/b -> @ala-js/a.",
      },
    ]);
  });

  test("passes a listed, one way import", async () => {
    const result = await check({
      ...addon("adapters/a", "@ala-js/a", "export {};\n"),
      ...addon("adapters/b", "@ala-js/b", 'import "@ala-js/a";\n', ["@ala-js/a"]),
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 21: apps and templates use ala-js only through its exports", () => {
  test("fails on a relative path into a package, in apps and templates", async () => {
    const result = await check({
      ...app("apps/web", 'import "../../../packages/ala-js/src/core/index.ts";\n'),
      ...app("templates/basic", 'import { x } from "ala-js/nope";\nvoid x;\n'),
    });
    expect(result.violations.map((v) => [v.rule, v.file])).toEqual([
      [21, "apps/web/src/main.ts"],
      [21, "templates/basic/src/main.ts"],
    ]);
  });

  test("passes imports by name and inside the app", async () => {
    const result = await check({
      ...app("apps/web", 'import { core } from "ala-js";\nimport "./routes.ts";\nvoid core;\n'),
      "apps/web/src/routes.ts": "export {};\n",
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 22: tests use bun:test only (AC-10)", () => {
  test("fails when a test file imports another runner", async () => {
    const result = await check({
      "apps/web/package.json": json({ name: "web", private: true }),
      "apps/web/src/a.test.ts": 'import { test } from "vitest";\n',
      "apps/web/src/b.test.ts": 'import { jest } from "@jest/globals";\n',
      "apps/web/tests/helper.ts": 'import { describe } from "mocha";\n',
    });
    expect(result.violations.map((v) => [v.rule, v.file])).toEqual([
      [22, "apps/web/src/a.test.ts"],
      [22, "apps/web/src/b.test.ts"],
      [22, "apps/web/tests/helper.ts"],
    ]);
  });

  test("passes bun:test, and a runner name in a file that is not a test", async () => {
    const result = await check({
      "apps/web/package.json": json({ name: "web", private: true }),
      "apps/web/src/a.test.ts": 'import { test } from "bun:test";\n',
      "apps/web/src/vitest-config.ts": 'import "vitest";\n',
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 23: folders and published packages carry the six package facts", () => {
  test("fails when a folder README is missing", async () => {
    const result = await check({ [`${SRC}/core/README.md`]: null });
    expect(result.violations).toEqual([
      {
        rule: 23,
        file: `${SRC}/core/README.md`,
        line: 1,
        message: "is missing. Write the README.",
      },
    ]);
  });

  test("fails when the first line is not exactly Tier: N", async () => {
    for (const first of ["Tier: 4", "tier: 1", " Tier: 1", "# core"]) {
      const result = await check({ [`${SRC}/core/README.md`]: `${first}\n${readme()}` });
      expect(rulesOf(result)).toEqual([23]);
    }
  });

  test("fails on each missing heading, matched only as an exact level two line", async () => {
    const result = await check({
      [`${SRC}/core/README.md`]: readme({ tier: 1 })
        .replace("## Contracts", "### Contracts")
        .replace("## Public API", "## Public API (draft)"),
    });
    expect(result.violations.map((v) => v.message)).toEqual([
      'has no "## Public API" heading.',
      'has no "## Contracts" heading.',
    ]);
  });

  test("fails when a published package has no README", async () => {
    const result = await check({
      "packages/create-ala/package.json": json({ name: "create-ala" }),
      "packages/create-ala/src/index.ts": "export {};\n",
    });
    expect(result.violations.map((v) => [v.rule, v.file])).toEqual([
      [23, "packages/create-ala/README.md"],
    ]);
  });

  test("passes a private package without a README", async () => {
    const result = await check({
      "packages/tools/package.json": json({ name: "tools", private: true }),
      "packages/tools/src/index.ts": "export {};\n",
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 24: among tier 1 folders, only core imports http (spec 0003)", () => {
  const http = folder("http", 1, "export const http = 1;\n");

  test("fails when a tier 1 folder other than core imports http", async () => {
    const result = await check({
      ...http,
      ...folder(
        "events",
        1,
        'import { http } from "../http/index.ts";\nexport const events = http;\n',
        ["http"],
      ),
    });
    expect(result.violations).toEqual([
      {
        rule: 24,
        file: `${SRC}/events/index.ts`,
        line: 1,
        message:
          "folder events is tier 1 and imports folder http. Among tier 1 folders, only core may import http.",
      },
    ]);
  });

  test("an import type of http still fails", async () => {
    const result = await check({
      ...http,
      ...folder(
        "events",
        1,
        'import type { http } from "../http/index.ts";\nexport type Events = typeof http;\n',
        ["http"],
      ),
    });
    expect(rulesOf(result)).toEqual([24]);
  });

  test("passes core, higher tiers, and test files importing http", async () => {
    const result = await check({
      ...http,
      [`${SRC}/core/README.md`]: readme({ tier: 1, dependencies: ["http"] }),
      [`${SRC}/core/index.ts`]:
        'import { http } from "../http/index.ts";\nexport { core } from "./core.ts";\nexport const kernel = http;\n',
      ...folder(
        "routing",
        2,
        'import { http } from "../http/index.ts";\nexport const routing = http;\n',
        ["http"],
      ),
      ...folder("events", 1, "export const events = 1;\n"),
      [`${SRC}/events/events.test.ts`]:
        'import { test } from "bun:test";\nimport { http } from "../http/index.ts";\ntest("x", () => void http);\n',
    });
    expect(result.violations).toEqual([]);
  });
});

describe("rule 25: core and http never import container (spec 0005)", () => {
  const container = folder("container", 1, "export const container = 1;\n");

  test.each(["core", "http"])("fails when %s imports container", async (from) => {
    const result = await check({
      ...container,
      ...folder(
        from,
        1,
        `import type { container } from "../container/index.ts";\nexport type X = typeof container;\n`,
        ["container"],
      ),
    });
    expect(result.violations).toEqual([
      {
        rule: 25,
        file: `${SRC}/${from}/index.ts`,
        line: 1,
        message: `folder ${from} imports folder container. core and http reach the container only through the ScopeOpener contract in http.`,
      },
    ]);
  });

  test("passes test files in core and http, and other folders importing container", async () => {
    const result = await check({
      ...container,
      [`${SRC}/core/scopes.test.ts`]:
        'import { test } from "bun:test";\nimport { container } from "../container/index.ts";\ntest("x", () => void container);\n',
      ...folder("http", 1, "export const http = 1;\n"),
      [`${SRC}/http/kernel.test.ts`]:
        'import { test } from "bun:test";\nimport { container } from "../container/index.ts";\ntest("x", () => void container);\n',
      ...folder(
        "queue",
        1,
        'import { container } from "../container/index.ts";\nexport const queue = container;\n',
        ["container"],
      ),
    });
    expect(result.violations).toEqual([]);
  });
});

describe("what the check reads", () => {
  test("it skips dist, node_modules, and glob matches without a package.json", async () => {
    const result = await check({
      "packages/ala-js/dist/index.d.ts": 'import "elysia";\n',
      "packages/ala-js/node_modules/x/index.ts": 'import "elysia";\n',
      "adapters/empty/src/index.ts": 'import "../../packages/ala-js/src/index.ts";\n',
    });
    expect(result.violations).toEqual([]);
    expect(result.filesRead).toBe(6);
  });

  test("it reads dot folders inside a package", async () => {
    const result = await check({ [`${SRC}/core/.hidden/a.ts`]: 'import "elysia";\n' });
    expect(result.violations.map((v) => [v.rule, v.file])).toEqual([
      [2, `${SRC}/core/.hidden/a.ts`],
    ]);
  });

  test("a tests/ file in ala-js is still held to rule 2", async () => {
    const result = await check({ "packages/ala-js/tests/conformance.ts": 'import "vitest";\n' });
    expect(rulesOf(result)).toEqual([2, 22]);
  });

  test("violations are sorted by file, then line, then rule", async () => {
    const result = await check({
      [`${SRC}/core/core.ts`]: 'import "z";\nimport "./a";\nexport const core = 1;\n',
      [`${SRC}/core/a.ts`]: 'import "y";\n',
    });
    expect(result.violations.map((v) => `${v.file}:${v.line}:${v.rule}`)).toEqual([
      `${SRC}/core/a.ts:1:2`,
      `${SRC}/core/core.ts:1:2`,
      `${SRC}/core/core.ts:2:13`,
    ]);
  });
});

describe("rule 26: only testing imports logging at run time (spec 0007)", () => {
  const logging = folder("logging", 1, "export const createLogger = () => 1;\n");

  test.each([
    [
      "a value import",
      'import { createLogger } from "../logging/index.ts";\nexport const http = createLogger;\n',
    ],
    [
      "a mixed import",
      'import { type createLogger } from "../logging/index.ts";\nexport type X = typeof createLogger;\n',
    ],
  ])("fails when http has %s of logging", async (_, source) => {
    const result = await check({ ...logging, ...folder("http", 1, source, ["logging"]) });
    expect(result.violations).toEqual([
      {
        rule: 26,
        file: `${SRC}/http/index.ts`,
        line: 1,
        message:
          "folder http imports folder logging at run time. Only testing may; use import type.",
      },
    ]);
  });

  test("fails when the assembly point exports logging again", async () => {
    const result = await check({
      ...logging,
      "packages/ala-js/src/index.ts":
        'export { core } from "./core/index.ts";\nexport { createLogger } from "./logging/index.ts";\n',
    });
    expect(rulesOf(result)).toEqual([26]);
  });

  test("passes import type, test files, and testing", async () => {
    const result = await check({
      ...logging,
      ...folder(
        "http",
        1,
        'import type { createLogger } from "../logging/index.ts";\nexport type X = typeof createLogger;\n',
        ["logging"],
      ),
      [`${SRC}/http/kernel.test.ts`]:
        'import { test } from "bun:test";\nimport { createLogger } from "../logging/index.ts";\ntest("x", () => void createLogger);\n',
      ...folder(
        "testing",
        3,
        'import { createLogger } from "../logging/index.ts";\nexport const fake = createLogger;\n',
        ["logging"],
      ),
    });
    expect(result.violations).toEqual([]);
  });
});
