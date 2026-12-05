// Reads the workspace for the boundary check (spec 0002, "What the check reads").
//
// Everything is read up front into a plain model, so the rules are pure
// functions over data. An unreadable file or a malformed manifest throws a
// CheckError: the check fails closed, never passes silently.

import { existsSync } from "node:fs";
import { join, posix } from "node:path";
import { ScanError, scanImports, type ImportRef } from "./scan.ts";

/** An error that stops the check with exit 2. */
export class CheckError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CheckError";
  }
}

export const ALA_JS_DIR = "packages/ala-js";
export const ALA_JS_SRC = `${ALA_JS_DIR}/src`;

export const REQUIRED_HEADINGS = [
  "Responsibility",
  "Public API",
  "Dependencies",
  "Contracts",
  "Testing requirements",
  "Compatibility policy",
] as const;

export type Readme = {
  path: string;
  lines: string[];
  /** The N of an exact first line `Tier: N` (0 to 3), or null. */
  tier: number | null;
  /** Level two headings, by exact title, with their line numbers. */
  headings: Map<string, number>;
  /** First code span of each bullet under `## Dependencies`. */
  dependencies: Set<string>;
  runsOutsideServer: boolean;
};

export type SourceFile = {
  /** Relative to the repository root, with `/`. */
  path: string;
  imports: ImportRef[];
  isTest: boolean;
};

export type PackageKind = "ala-js" | "addon" | "app" | "plain";

export type WorkspacePackage = {
  dir: string;
  kind: PackageKind;
  manifestPath: string;
  manifestText: string;
  manifest: Record<string, unknown>;
  readme: Readme | null;
  files: SourceFile[];
};

export type Folder = { name: string; readme: Readme | null };

export type Workspace = {
  root: string;
  packages: WorkspacePackage[];
  /** The `ala-js` package. Reading fails when it is missing. */
  alaJs: WorkspacePackage;
  /** Folders of `ala-js` that hold at least one `.ts` file, by name. */
  folders: Map<string, Folder>;
};

async function readText(root: string, path: string): Promise<string> {
  try {
    return await Bun.file(join(root, path)).text();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CheckError(`cannot read ${path}: ${reason}`);
  }
}

async function readJson(root: string, path: string): Promise<[string, Record<string, unknown>]> {
  const text = await readText(root, path);
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CheckError(`malformed manifest ${path}: ${reason}`);
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new CheckError(`malformed manifest ${path}: not a JSON object`);
  }
  return [text, value as Record<string, unknown>];
}

export function parseReadme(path: string, text: string): Readme {
  const lines = text.split(/\r?\n/);
  const tierMatch = /^Tier: ([0-3])$/.exec(lines[0] ?? "");
  const headings = new Map<string, number>();
  const dependencies = new Set<string>();
  let inFence = false;
  let inDependencies = false;

  lines.forEach((line, index) => {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;
    if (line.startsWith("## ")) {
      const title = line.slice(3);
      if (!headings.has(title)) headings.set(title, index + 1);
      inDependencies = title === "Dependencies";
      return;
    }
    if (inDependencies && /^\s*[-*]\s/.test(line)) {
      const span = /`([^`]+)`/.exec(line);
      if (span) dependencies.add(span[1]!);
    }
  });

  return {
    path,
    lines,
    tier: tierMatch ? Number(tierMatch[1]) : null,
    headings,
    dependencies,
    runsOutsideServer: lines.includes("Runs outside the Bun server."),
  };
}

async function readReadme(root: string, path: string): Promise<Readme | null> {
  if (!existsSync(join(root, path))) return null;
  return parseReadme(path, await readText(root, path));
}

export function isTestFile(packageDir: string, path: string): boolean {
  return path.endsWith(".test.ts") || path.startsWith(`${packageDir}/tests/`);
}

function workspacePatterns(manifest: Record<string, unknown>): string[] {
  const { workspaces } = manifest;
  const list = Array.isArray(workspaces)
    ? workspaces
    : typeof workspaces === "object" && workspaces !== null
      ? (workspaces as { packages?: unknown }).packages
      : undefined;
  if (list === undefined) return [];
  if (!Array.isArray(list) || !list.every((entry) => typeof entry === "string")) {
    throw new CheckError("malformed manifest package.json: workspaces must list strings");
  }
  return list;
}

function packageKind(dir: string): PackageKind {
  if (dir === ALA_JS_DIR) return "ala-js";
  const group = dir.split("/")[0];
  if (group === "adapters" || group === "integrations") return "addon";
  if (group === "apps" || group === "templates") return "app";
  return "plain";
}

async function readSourceFiles(root: string, dir: string): Promise<SourceFile[]> {
  const glob = new Bun.Glob("**/*.ts");
  const relative = (
    await Array.fromAsync(glob.scan({ cwd: join(root, dir), onlyFiles: true, dot: true }))
  )
    .map((path) => path.replaceAll("\\", "/"))
    .filter((path) => !path.split("/").some((part) => part === "dist" || part === "node_modules"))
    .toSorted();

  const files: SourceFile[] = [];
  for (const rel of relative) {
    const path = `${dir}/${rel}`;
    const text = await readText(root, path);
    let imports: ImportRef[];
    try {
      imports = scanImports(text);
    } catch (error) {
      if (error instanceof ScanError) throw new CheckError(`cannot scan ${path}: ${error.message}`);
      throw error;
    }
    files.push({ path, imports, isTest: isTestFile(dir, path) });
  }
  return files;
}

/** Reads every workspace package the boundary check covers. */
export async function readWorkspace(root: string): Promise<Workspace> {
  const [, rootManifest] = await readJson(root, "package.json");
  const patterns = workspacePatterns(rootManifest);
  // Nothing to check is an error, never a silent pass.
  if (patterns.length === 0) throw new CheckError("package.json lists no workspaces to check");
  if (existsSync(join(root, "templates")) && !patterns.includes("templates/*")) {
    patterns.push("templates/*");
  }

  const dirs = new Set<string>();
  for (const pattern of patterns) {
    const glob = new Bun.Glob(`${pattern.replace(/\/+$/, "")}/package.json`);
    for await (const match of glob.scan({ cwd: root, onlyFiles: true })) {
      const manifestPath = match.replaceAll("\\", "/");
      if (manifestPath.split("/").includes("node_modules")) continue;
      dirs.add(posix.dirname(manifestPath));
    }
  }

  const packages: WorkspacePackage[] = [];
  for (const dir of [...dirs].toSorted()) {
    const manifestPath = `${dir}/package.json`;
    const [manifestText, manifest] = await readJson(root, manifestPath);
    packages.push({
      dir,
      kind: packageKind(dir),
      manifestPath,
      manifestText,
      manifest,
      readme: await readReadme(root, `${dir}/README.md`),
      files: await readSourceFiles(root, dir),
    });
  }

  const alaJs = packages.find((pkg) => pkg.kind === "ala-js");
  if (alaJs === undefined) {
    throw new CheckError(
      `no workspace package at ${ALA_JS_DIR}, so most rules would check nothing`,
    );
  }
  const folders = new Map<string, Folder>();
  for (const file of alaJs.files) {
    const name = folderOf(file.path);
    if (name === null || folders.has(name)) continue;
    folders.set(name, { name, readme: await readReadme(root, `${ALA_JS_SRC}/${name}/README.md`) });
  }

  return { root, packages, alaJs, folders };
}

/** The `ala-js` folder a path belongs to, or null when it is not inside one. */
export function folderOf(path: string): string | null {
  if (!path.startsWith(`${ALA_JS_SRC}/`)) return null;
  const parts = path.slice(ALA_JS_SRC.length + 1).split("/");
  return parts.length > 1 ? parts[0]! : null;
}
