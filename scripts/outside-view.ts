// The outside view check (spec 0001, "First scaffold").
//
// It builds the workspace, packs `ala-js` into a new temp folder, and creates a
// throwaway app there that installs the tarball the way an outside user would.
// The check passes only when all three hold:
//   1. `bun index.ts` prints the floor version.
//   2. `bun check` passes under a strict app tsconfig with no custom conditions.
//   3. `bun build --compile` makes an executable that prints the floor version.
// The temp folder is removed when the script ends. Installing `@types/bun`
// needs the npm registry or a warm Bun cache.

import { $ } from "bun";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MIN_BUN_VERSION } from "../packages/ala-js/src/index.ts";

const root = join(import.meta.dir, "..");
const bun = process.execPath;

const appPackage = (tarball: string) => ({
  name: "ala-outside-view",
  private: true,
  type: "module",
  dependencies: { "ala-js": `file:./${tarball}` },
  devDependencies: { "@types/bun": `^${MIN_BUN_VERSION}` },
});

const appTsconfig = {
  compilerOptions: {
    lib: ["ESNext"],
    target: "ESNext",
    module: "Preserve",
    moduleResolution: "bundler",
    allowImportingTsExtensions: true,
    noEmit: true,
    strict: true,
    types: ["bun"],
    skipLibCheck: false,
    noUnusedLocals: true,
    exactOptionalPropertyTypes: true,
  },
  include: ["index.ts"],
};

const appSource = `import { MIN_BUN_VERSION, assertSupportedRuntime } from "ala-js";

assertSupportedRuntime();
console.log(MIN_BUN_VERSION);
`;

const failures: string[] = [];

function expectOutput(label: string, actual: string) {
  const output = actual.trim();
  if (output === MIN_BUN_VERSION) {
    console.log(`ok   ${label} printed ${output}`);
  } else {
    failures.push(`${label} printed ${JSON.stringify(output)}, expected ${MIN_BUN_VERSION}`);
  }
}

const dir = await mkdtemp(join(tmpdir(), "ala-outside-view-"));
try {
  console.log("step build: bun run build");
  await $`${bun} run build`.cwd(root);

  console.log(`step pack: ala-js into ${dir}`);
  await $`${bun} pm pack --destination ${dir}`.cwd(join(root, "packages/ala-js")).quiet();
  const tarballs = (
    await Array.fromAsync(new Bun.Glob("ala-js-*.tgz").scan({ cwd: dir }))
  ).toSorted();
  const tarball = tarballs.at(-1);
  if (tarball === undefined) throw new Error(`bun pm pack wrote no ala-js tarball into ${dir}`);

  await Bun.write(join(dir, "package.json"), JSON.stringify(appPackage(tarball), null, 2));
  await Bun.write(join(dir, "tsconfig.json"), JSON.stringify(appTsconfig, null, 2));
  await Bun.write(join(dir, "index.ts"), appSource);

  console.log("step install: the tarball and @types/bun");
  await $`${bun} install`.cwd(dir).quiet();

  expectOutput("bun index.ts", await $`${bun} index.ts`.cwd(dir).text());

  const check = await $`${bun} check`.cwd(dir).nothrow().quiet();
  if (check.exitCode === 0) {
    console.log("ok   bun check passed with a strict app tsconfig");
  } else {
    failures.push(`bun check failed (exit ${check.exitCode}):\n${check.stdout}${check.stderr}`);
  }

  const executable = join(dir, process.platform === "win32" ? "app.exe" : "app");
  await $`${bun} build --compile index.ts --outfile ${executable}`.cwd(dir).quiet();
  expectOutput("compiled executable", await $`${executable}`.cwd(dir).text());
} catch (error) {
  // A failed Bun Shell command throws a ShellError that carries its output.
  const shell = error instanceof $.ShellError ? `\n${error.stdout}${error.stderr}` : "";
  failures.push(`${error instanceof Error ? error.message : String(error)}${shell}`);
} finally {
  await rm(dir, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`outside view failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("outside view passed");
