// The automated dependency rules (spec 0002, "Rules the check automates").
//
// Each rule is a function over the workspace model that returns violations.
// The numbers are the rule numbers of spec 0001, plus 22 and 23 from spec 0002,
// 24 from spec 0003, 25 from spec 0005, and 26 from spec 0007, so a message points straight at the
// rule text. A new rule is one more function in RULES.

import { posix } from "node:path";
import type { ImportRef } from "./scan.ts";
import {
  ALA_JS_DIR,
  ALA_JS_SRC,
  REQUIRED_HEADINGS,
  folderOf,
  type Readme,
  type SourceFile,
  type Workspace,
  type WorkspacePackage,
} from "./workspace.ts";

export type Violation = { rule: number; file: string; line: number; message: string };

export type Rule = (workspace: Workspace) => Violation[];

const TEST_RUNNERS = ["vitest", "jest", "@jest/globals", "mocha"];
const PRIVATE_FOLDERS = new Set(["cli", "testing"]);
const ASSEMBLY_POINT = `${ALA_JS_SRC}/index.ts`;

const isRelative = (specifier: string) =>
  specifier === "." ||
  specifier === ".." ||
  specifier.startsWith("./") ||
  specifier.startsWith("../");

/** Resolves a relative specifier lexically, against the importing file. */
const resolve = (file: string, specifier: string) =>
  posix.normalize(posix.join(posix.dirname(file), specifier));

const inside = (path: string, dir: string) => path === dir || path.startsWith(`${dir}/`);

const failsRule13 = (specifier: string) =>
  isRelative(specifier) && !specifier.endsWith(".ts") && !specifier.endsWith(".json");

/** The line where `"key":` opens a manifest field, or 1. */
function lineOfKey(text: string, key: string): number {
  const index = text.split(/\r?\n/).findIndex((line) => line.includes(`"${key}":`));
  return index === -1 ? 1 : index + 1;
}

/** Code unit order, so output and cycle sites never depend on the machine locale. */
export const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Imports with their file, for the files a rule looks at. */
function* importsOf(files: SourceFile[]): Generator<[SourceFile, ImportRef]> {
  for (const file of files) for (const ref of file.imports) yield [file, ref];
}

/** The folder a relative import lands in, when it lands in an `ala-js` folder. */
function targetFolder(file: string, ref: ImportRef): string | null {
  return isRelative(ref.specifier) ? folderOf(resolve(file, ref.specifier)) : null;
}

/** Imports from a non test file of a folder into another folder. */
function* folderEdges(workspace: Workspace) {
  for (const [file, ref] of importsOf(workspace.alaJs.files)) {
    if (file.isTest) continue;
    const from = folderOf(file.path);
    const to = targetFolder(file.path, ref);
    if (from === null || to === null || from === to) continue;
    yield { file, ref, from, to };
  }
}

/** Every distinct elementary cycle, each written from its alphabetically first node. */
function findCycles(edges: Map<string, Set<string>>): string[][] {
  const nodes = [...edges.keys()].toSorted();
  const cycles: string[][] = [];
  for (const start of nodes) {
    const walk = (node: string, path: string[], seen: Set<string>) => {
      for (const next of [...(edges.get(node) ?? [])].toSorted()) {
        if (next === start) cycles.push([...path, start]);
        else if (next > start && !seen.has(next)) {
          seen.add(next);
          walk(next, [...path, next], seen);
          seen.delete(next);
        }
      }
    };
    walk(start, [start], new Set([start]));
  }
  return cycles;
}

/** Reports cycles in a graph of named edges, each at the site of its first edge. */
function cycleViolations(
  rule: number,
  label: string,
  sites: { from: string; to: string; file: string; line: number }[],
): Violation[] {
  const edges = new Map<string, Set<string>>();
  const firstSite = new Map<string, { file: string; line: number }>();
  const ordered = sites.toSorted((a, b) => compareText(a.file, b.file) || a.line - b.line);
  for (const site of ordered) {
    if (!edges.has(site.from)) edges.set(site.from, new Set());
    edges.get(site.from)!.add(site.to);
    const key = `${site.from}\u0000${site.to}`;
    if (!firstSite.has(key)) firstSite.set(key, { file: site.file, line: site.line });
  }
  return findCycles(edges).map((cycle) => {
    const site = firstSite.get(`${cycle[0]}\u0000${cycle[1]}`)!;
    return { rule, ...site, message: `${label} cycle: ${cycle.join(" -> ")}.` };
  });
}

/** The README Dependencies check shared by rules 4 and 19. */
const lists = (readme: Readme | null, name: string) => readme?.dependencies.has(name) ?? false;

/** Rule 1: ala-js has no runtime dependencies. */
const rule1: Rule = ({ alaJs }) => {
  return ["dependencies", "peerDependencies", "optionalDependencies"].flatMap((key) => {
    const value = alaJs.manifest[key];
    if (typeof value !== "object" || value === null || Object.keys(value).length === 0) return [];
    return [
      {
        rule: 1,
        file: alaJs.manifestPath,
        line: lineOfKey(alaJs.manifestText, key),
        message: `ala-js has ${key}. ala-js must have no runtime dependencies.`,
      },
    ];
  });
};

/** Rule 2: ala-js imports only relative paths inside itself, bun, bun:*, and node:*. */
const rule2: Rule = ({ alaJs }) => {
  const violations: Violation[] = [];
  for (const [file, ref] of importsOf(alaJs.files)) {
    const { specifier } = ref;
    if (isRelative(specifier)) {
      if (!inside(resolve(file.path, specifier), ALA_JS_DIR)) {
        violations.push({
          rule: 2,
          file: file.path,
          line: ref.line,
          message: `imports "${specifier}", which resolves outside ${ALA_JS_DIR}.`,
        });
      }
      continue;
    }
    if (specifier === "bun" || specifier.startsWith("bun:") || specifier.startsWith("node:")) {
      continue;
    }
    violations.push({
      rule: 2,
      file: file.path,
      line: ref.line,
      message: `imports "${specifier}". ala-js may import only relative paths, bun, bun:*, and node:* modules.`,
    });
  }
  return violations;
};

/** Rule 3: a folder imports only folders of the same or a lower tier. */
const rule3: Rule = (workspace) => {
  const violations: Violation[] = [];
  for (const { file, ref, from, to } of folderEdges(workspace)) {
    const fromTier = workspace.folders.get(from)?.readme?.tier ?? null;
    const toTier = workspace.folders.get(to)?.readme?.tier ?? null;
    // A missing tier is rule 23.
    if (fromTier === null || toTier === null) continue;
    if (toTier > fromTier) {
      violations.push({
        rule: 3,
        file: file.path,
        line: ref.line,
        message: `folder ${from} (tier ${fromTier}) imports folder ${to} (tier ${toTier}). A folder may import only folders of its own tier or lower.`,
      });
    }
  }
  return violations;
};

/** Rule 4: imports into another folder go through its index.ts and are listed in the README. */
const rule4: Rule = (workspace) => {
  const violations: Violation[] = [];
  for (const [file, ref] of importsOf(workspace.alaJs.files)) {
    if (file.isTest) continue;
    const from = file.path === ASSEMBLY_POINT ? null : folderOf(file.path);
    if (from === null && file.path !== ASSEMBLY_POINT) continue;
    const to = targetFolder(file.path, ref);
    if (to === null || to === from || failsRule13(ref.specifier)) continue;

    const where = from === null ? "the assembly point" : `folder ${from}`;
    if (resolve(file.path, ref.specifier) !== `${ALA_JS_SRC}/${to}/index.ts`) {
      violations.push({
        rule: 4,
        file: file.path,
        line: ref.line,
        message: `${where} imports "${ref.specifier}". Import another folder only through its index.ts.`,
      });
    }
    const readme = from === null ? null : (workspace.folders.get(from)?.readme ?? null);
    // A missing README is rule 23.
    if (from !== null && readme !== null && !lists(readme, to)) {
      violations.push({
        rule: 4,
        file: file.path,
        line: ref.line,
        message: `folder ${from} imports folder ${to}, which its README does not list under Dependencies.`,
      });
    }
  }
  return violations;
};

/** Rule 5: no cycle in the folder graph. */
const rule5: Rule = (workspace) =>
  cycleViolations(
    5,
    "folder",
    [...folderEdges(workspace)].map(({ file, ref, from, to }) => ({
      from,
      to,
      file: file.path,
      line: ref.line,
    })),
  );

/** Rule 6: a tier 0 folder imports no other folder. */
const rule6: Rule = (workspace) =>
  [...folderEdges(workspace)]
    .filter(({ from }) => workspace.folders.get(from)?.readme?.tier === 0)
    .map(({ file, ref, from, to }) => ({
      rule: 6,
      file: file.path,
      line: ref.line,
      message: `folder ${from} is tier 0 and imports folder ${to}. A tier 0 folder imports no other folder.`,
    }));

/** Rule 7: only cli and testing import cli or testing. */
const rule7: Rule = (workspace) =>
  [...folderEdges(workspace)]
    .filter(({ from, to }) => PRIVATE_FOLDERS.has(to) && !PRIVATE_FOLDERS.has(from))
    .map(({ file, ref, from, to }) => ({
      rule: 7,
      file: file.path,
      line: ref.line,
      message: `folder ${from} imports folder ${to}. Only cli and testing may import cli or testing.`,
    }));

/** Rule 8: the assembly point imports tier 0 and 1 only, folders never import it, and src holds only it. */
const rule8: Rule = (workspace) => {
  const violations: Violation[] = [];
  for (const [file, ref] of importsOf(workspace.alaJs.files)) {
    if (file.isTest) continue;
    if (file.path === ASSEMBLY_POINT) {
      const to = targetFolder(file.path, ref);
      const tier = to === null ? null : (workspace.folders.get(to)?.readme?.tier ?? null);
      if (to !== null && tier !== null && tier > 1) {
        violations.push({
          rule: 8,
          file: file.path,
          line: ref.line,
          message: `the assembly point imports folder ${to} (tier ${tier}). It may import only tier 0 and tier 1 folders.`,
        });
      }
    } else if (
      folderOf(file.path) !== null &&
      isRelative(ref.specifier) &&
      resolve(file.path, ref.specifier) === ASSEMBLY_POINT
    ) {
      violations.push({
        rule: 8,
        file: file.path,
        line: ref.line,
        message: `imports the assembly point src/index.ts. Folders never import the root export.`,
      });
    }
  }
  for (const file of workspace.alaJs.files) {
    const inSrc = file.path.startsWith(`${ALA_JS_SRC}/`) && folderOf(file.path) === null;
    if (inSrc && file.path !== ASSEMBLY_POINT && !file.isTest) {
      violations.push({
        rule: 8,
        file: file.path,
        line: 1,
        message: `sits directly in src. Only index.ts and test files belong there; put it in a folder.`,
      });
    }
  }
  return violations;
};

/** Rule 13: relative imports end in .ts or .json. */
const rule13: Rule = ({ packages }) =>
  packages.flatMap((pkg) =>
    [...importsOf(pkg.files)]
      .filter(([, ref]) => failsRule13(ref.specifier))
      .map(([file, ref]) => ({
        rule: 13,
        file: file.path,
        line: ref.line,
        message: `imports "${ref.specifier}". A relative import ends in .ts or .json.`,
      })),
  );

const addons = (workspace: Workspace) => workspace.packages.filter((pkg) => pkg.kind === "addon");
const runsInServer = (pkg: WorkspacePackage) => !(pkg.readme?.runsOutsideServer ?? false);

/** Rule 15: add ons take ala-js as a workspace peer and dev dependency. */
const rule15: Rule = (workspace) =>
  addons(workspace)
    .filter(runsInServer)
    .flatMap((pkg) =>
      (
        [
          ["peerDependencies", "workspace:^"],
          ["devDependencies", "workspace:*"],
        ] as const
      ).flatMap(([key, expected]) => {
        const section = pkg.manifest[key];
        const actual =
          typeof section === "object" && section !== null
            ? (section as Record<string, unknown>)["ala-js"]
            : undefined;
        if (actual === expected) return [];
        return [
          {
            rule: 15,
            file: pkg.manifestPath,
            line: lineOfKey(pkg.manifestText, key),
            message: `${key} must hold "ala-js": "${expected}".`,
          },
        ];
      }),
    );

/** The `exports` keys of ala-js. */
function alaJsExportKeys(workspace: Workspace): Set<string> {
  const { exports } = workspace.alaJs.manifest;
  if (typeof exports === "string") return new Set(["."]);
  if (typeof exports !== "object" || exports === null) return new Set();
  const keys = Object.keys(exports);
  return new Set(keys.some((key) => key.startsWith(".")) ? keys : ["."]);
}

/** Shared by rules 17 and 21: no reaching into another package, ala-js only through exports. */
function packageReach(rule: number, workspace: Workspace, pkg: WorkspacePackage): Violation[] {
  const keys = alaJsExportKeys(workspace);
  const violations: Violation[] = [];
  for (const [file, ref] of importsOf(pkg.files)) {
    const { specifier } = ref;
    if (isRelative(specifier)) {
      const target = resolve(file.path, specifier);
      const other = workspace.packages.find((p) => p !== pkg && inside(target, p.dir));
      if (other !== undefined) {
        violations.push({
          rule,
          file: file.path,
          line: ref.line,
          message: `imports "${specifier}", which reaches into ${other.dir}. Import another package by its name.`,
        });
      }
    } else if (specifier === "ala-js" || specifier.startsWith("ala-js/")) {
      const key = specifier === "ala-js" ? "." : `./${specifier.slice("ala-js/".length)}`;
      if (!keys.has(key)) {
        violations.push({
          rule,
          file: file.path,
          line: ref.line,
          message: `imports "${specifier}", which is not in the ala-js exports map.`,
        });
      }
    }
  }
  return violations;
}

/** Rule 17: add ons use ala-js only through its exports. */
const rule17: Rule = (workspace) =>
  addons(workspace)
    .filter(runsInServer)
    .flatMap((pkg) => packageReach(17, workspace, pkg));

const addonName = (specifier: string) => specifier.split("/").slice(0, 2).join("/");

/** Rule 19: add ons list their @ala-js/* imports and do not import each other in a cycle. */
const rule19: Rule = (workspace) => {
  const violations: Violation[] = [];
  const sites: { from: string; to: string; file: string; line: number }[] = [];
  for (const pkg of addons(workspace)) {
    const self = typeof pkg.manifest.name === "string" ? pkg.manifest.name : pkg.dir;
    for (const [file, ref] of importsOf(pkg.files)) {
      if (!ref.specifier.startsWith("@ala-js/")) continue;
      const name = addonName(ref.specifier);
      if (name === self) continue;
      sites.push({ from: self, to: name, file: file.path, line: ref.line });
      if (!lists(pkg.readme, name)) {
        violations.push({
          rule: 19,
          file: file.path,
          line: ref.line,
          message: `imports "${ref.specifier}", but the ${pkg.dir} README does not list ${name} under Dependencies.`,
        });
      }
    }
  }
  return [...violations, ...cycleViolations(19, "add on", sites)];
};

/** Rule 21: apps and templates use ala-js only through its exports. */
const rule21: Rule = (workspace) =>
  workspace.packages
    .filter((pkg) => pkg.kind === "app")
    .flatMap((pkg) => packageReach(21, workspace, pkg));

/** Rule 22: tests use bun:test only. */
const rule22: Rule = ({ packages }) =>
  packages.flatMap((pkg) =>
    [...importsOf(pkg.files)]
      .filter(([file, ref]) => {
        if (!file.isTest) return false;
        return TEST_RUNNERS.some((runner) => inside(ref.specifier, runner));
      })
      .map(([file, ref]) => ({
        rule: 22,
        file: file.path,
        line: ref.line,
        message: `imports "${ref.specifier}". Tests use bun:test only.`,
      })),
  );

function readmeFacts(rule: number, path: string, readme: Readme | null, tiered: boolean) {
  if (readme === null) {
    return [{ rule, file: path, line: 1, message: "is missing. Write the README." }];
  }
  const violations: Violation[] = [];
  if (tiered && readme.tier === null) {
    violations.push({
      rule,
      file: path,
      line: 1,
      message: "must start with the exact line `Tier: N`, where N is 0, 1, 2, or 3.",
    });
  }
  for (const heading of REQUIRED_HEADINGS) {
    if (!readme.headings.has(heading)) {
      violations.push({ rule, file: path, line: 1, message: `has no "## ${heading}" heading.` });
    }
  }
  return violations;
}

/** Rule 23: every folder and published package carries the six package facts. */
const rule23: Rule = (workspace) => [
  ...[...workspace.folders.values()].flatMap((folder) =>
    readmeFacts(23, `${ALA_JS_SRC}/${folder.name}/README.md`, folder.readme, true),
  ),
  ...workspace.packages
    .filter((pkg) => pkg.manifest.private !== true)
    .flatMap((pkg) => readmeFacts(23, `${pkg.dir}/README.md`, pkg.readme, false)),
];

/** Rule 24 (spec 0003): among tier 1 folders, only core imports http. */
const rule24: Rule = (workspace) =>
  [...folderEdges(workspace)]
    .filter(
      ({ from, to }) =>
        to === "http" && from !== "core" && workspace.folders.get(from)?.readme?.tier === 1,
    )
    .map(({ file, ref, from }) => ({
      rule: 24,
      file: file.path,
      line: ref.line,
      message: `folder ${from} is tier 1 and imports folder http. Among tier 1 folders, only core may import http.`,
    }));

/** Rule 25 (spec 0005): core and http never import container; the container meets http by shape. */
const rule25: Rule = (workspace) =>
  [...folderEdges(workspace)]
    .filter(({ from, to }) => to === "container" && (from === "core" || from === "http"))
    .map(({ file, ref, from }) => ({
      rule: 25,
      file: file.path,
      line: ref.line,
      message: `folder ${from} imports folder container. core and http reach the container only through the ScopeOpener contract in http.`,
    }));

/**
 * Rule 26 (spec 0007): only testing imports logging at run time. Every other folder, and the
 * assembly point, uses `import type` only, so an app that never logs loads no logging code.
 * A mixed `import { type Logger }` counts as a run time import.
 */
const rule26: Rule = (workspace) => {
  const violations: Violation[] = [];
  for (const [file, ref] of importsOf(workspace.alaJs.files)) {
    if (file.isTest || ref.typeOnly) continue;
    const from = file.path === ASSEMBLY_POINT ? null : folderOf(file.path);
    if (from === null && file.path !== ASSEMBLY_POINT) continue;
    if (from === "logging" || from === "testing") continue;
    if (targetFolder(file.path, ref) !== "logging") continue;
    const where = from === null ? "the assembly point" : `folder ${from}`;
    violations.push({
      rule: 26,
      file: file.path,
      line: ref.line,
      message: `${where} imports folder logging at run time. Only testing may; use import type.`,
    });
  }
  return violations;
};

export const RULES: Rule[] = [
  rule1,
  rule2,
  rule3,
  rule4,
  rule5,
  rule6,
  rule7,
  rule8,
  rule13,
  rule15,
  rule17,
  rule19,
  rule21,
  rule22,
  rule23,
  rule24,
  rule25,
  rule26,
];
