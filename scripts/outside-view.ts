// The outside view check (spec 0001, "First scaffold"; extended by spec 0003).
//
// It builds the workspace, checks that the built `dist/http/*.d.ts` names no
// vendor type, packs `ala-js` into a new temp folder, and creates a throwaway
// app there that installs the tarball the way an outside user would. The app
// imports the root export, `ala-js/http`, `ala-js/routing`, and
// `ala-js/testing`, serves a one line app on port 0, fetches it, and stops it.
// Then (spec 0004, AC-14) it builds an app with one module and one `post` route
// whose body schema is a hand written Standard Schema, and calls `app.fetch`.
// Since spec 0005 (AC-14), that app's `provide` and `scopes` come from
// `ala-js/container`, and its handler reads a scoped value. Since spec 0006
// (AC-18), it also loads config through `ala-js/config` from a plain record,
// seals and opens a value through `ala-js/signing`, and checks that the root
// export carries neither. Since spec 0007 (AC-17), it creates a logger through
// `ala-js/logging` with the fake sink from `ala-js/testing`, checks one record
// with a context field and a redacted key, and checks that the root export does
// not carry the logger. Since spec 0008 (AC-14), it boots the same module
// through `bootApp` with a `defineProvider` provider and a `containerProvider`,
// calls `app.fetch`, and keeps a missing `provide` key a type error.
// The check passes only when:
//   1. No `dist/http/*.d.ts` file matches the vendor name pattern (AC-1).
//   2. `bun index.ts` prints exactly the floor version, then `200`, then `201`,
//      then `booted 201`, then `8080 true`, then `hello r1 [redacted]`.
//   3. `bun check` passes under a strict app tsconfig with no custom conditions.
//   4. `bun build --compile` makes an executable that prints the same lines.
// Each child step runs through Bun.spawn with a 30 second timeout. The temp
// folder is removed when the script ends. Installing `@types/bun` needs the npm
// registry or a warm Bun cache.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MIN_BUN_VERSION } from "../packages/ala-js/src/index.ts";

const root = join(import.meta.dir, "..");
const alaJsDir = join(root, "packages/ala-js");
const bun = process.execPath;
const STEP_TIMEOUT_MS = 30_000;

/** Vendor names that must not reach a public `http` signature (spec 0003, AC-1). */
const VENDOR_PATTERN = /\b(Server|BunRequest|Serve)\b|Bun\./;
/** Any reference to the vendor module itself, which would let other vendor types in. */
const VENDOR_MODULE = /from\s+["']bun["']|import\(\s*["']bun["']\s*\)|types\s*=\s*["']bun["']/;

const EXPECTED_OUTPUT = `${MIN_BUN_VERSION}\n200\n201\nbooted 201\n8080 true\nhello r1 [redacted]`;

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

const appSource = `import * as root from "ala-js";
import {
  MIN_BUN_VERSION,
  assertSupportedRuntime,
  bootApp,
  createApp,
  defineModule,
  defineProvider,
} from "ala-js";
import { loadConfig, secret, type Secret } from "ala-js/config";
import { createSigner, generateKey, type OpenResult } from "ala-js/signing";
import { bunEngine, type HttpApp, type HttpEngine, type StandardSchemaV1 } from "ala-js/http";
import { containerProvider, createContainer, scopeMetadataToken, token } from "ala-js/container";
import { post } from "ala-js/routing";
import { consoleSink, createLogger, type LogSink, type Logger } from "ala-js/logging";
import { fakeLogSink, httpEngineConformance, logSinkConformance } from "ala-js/testing";

assertSupportedRuntime();
console.log(MIN_BUN_VERSION);

// Typed but never called: describe throws outside the test runner.
const suite: (label: string, create: () => HttpEngine) => void = httpEngineConformance;
void suite;
const sinkSuite: (label: string, create: () => { sink: LogSink; written: () => number }) => void =
  logSinkConformance;
void sinkSuite;

const app: HttpApp = { fetch: () => new Response("hello from outside") };
const running = await bunEngine().serve(app, { port: 0, hostname: "127.0.0.1" });
try {
  const response = await fetch(running.url);
  await response.text();
  console.log(response.status);
} finally {
  await running.stop();
}

// Spec 0004, AC-14: a hand written Standard Schema, so the inferred types must
// survive the .d.ts files for body.name to type check.
const NewThing: StandardSchemaV1<unknown, { name: string }> = {
  "~standard": {
    version: 1,
    vendor: "outside-view",
    validate: (value) => {
      const name = (value as { name?: unknown } | null)?.name;
      return typeof name === "string" ? { value: { name } } : { issues: [{ message: "name" }] };
    },
  },
};

interface Greeter {
  greet(name: string): string;
}

const GreeterToken = token<Greeter>()("greeter");
const RequestIdToken = token<string>()("requestId");

const things = defineModule({
  name: "things",
  setup: ({ greeter }: { greeter: Greeter }) => ({
    routes: [
      post("/things", { body: NewThing, status: 201 }, ({ body, scope }) => ({
        greeting: greeter.greet(body.name),
        requestId: scope.get(RequestIdToken),
      })),
    ],
  }),
});

// Referenced but never called: a missing provide key must stay a type error.
function missingProvide() {
  // @ts-expect-error: provide lacks "greeter".
  createApp({ modules: [things], provide: {} });
}
void missingProvide;

const built = await createContainer()
  .singleton(GreeterToken, { make: () => ({ greet: (name: string) => \`hello \${name}\` }) })
  .scoped(RequestIdToken, { needs: [scopeMetadataToken], make: (metadata) => String(metadata.requestId) })
  .build();
const modular = createApp({ modules: [things], provide: built.provide, scopes: built });
const created = await modular.fetch(
  new Request("http://outside.test/things", { method: "POST", body: '{"name":"Sam"}' }),
);
await created.text();
console.log(created.status);
await modular.stop();

// Spec 0008, AC-14: the same module booted from providers.
const prefixProvider = defineProvider({
  name: "prefix",
  setup: () => ({ provide: { prefix: "hello" } }),
});
const booted = await bootApp({
  logger: createLogger({ sinks: [] }),
  providers: [
    prefixProvider,
    containerProvider("wiring", ({ prefix }: { prefix: string }) =>
      createContainer()
        .singleton(GreeterToken, { make: () => ({ greet: (name: string) => \`\${prefix} \${name}\` }) })
        .scoped(RequestIdToken, { needs: [scopeMetadataToken], make: (metadata) => String(metadata.requestId) }),
    ),
  ],
  modules: [things],
});
const bootedResponse = await booted.fetch(
  new Request("http://outside.test/things", { method: "POST", body: '{"name":"Sam"}' }),
);
await bootedResponse.text();
console.log("booted", bootedResponse.status);
await booted.stop();

// Referenced but never called: a provider key nothing adds must stay a type error.
function missingBootProvide() {
  const needsUrl = defineProvider({ name: "db", setup: ({ url }: { url: string }) => ({ provide: { db: url } }) });
  // @ts-expect-error: provide lacks "url".
  return bootApp({ logger: createLogger({ sinks: [] }), provide: {}, providers: [needsUrl], modules: [] });
}
void missingBootProvide;

// Spec 0006, AC-18: config and signing are their own subpaths, not root exports.
for (const name of ["loadConfig", "createSigner", "secret"]) {
  if (name in root) throw new Error(\`the root export carries \${name}\`);
}
const PortSchema: StandardSchemaV1<unknown, { PORT: number }> = {
  "~standard": {
    version: 1,
    vendor: "outside-view",
    validate: (value) => ({ value: { PORT: Number((value as { PORT?: string }).PORT ?? "0") } }),
  },
};
const config = loadConfig({
  schema: PortSchema,
  env: { PORT: "8080" },
  map: (values) => ({ port: values.PORT, key: secret(generateKey()) }),
});
const key: Secret<string> = config.key;
const signer = await createSigner({ key });
const sealed = await signer.for("outside").seal({ ok: 1 });
const opened: OpenResult = await signer.for("outside").open(sealed);
console.log(config.port, opened.ok);

// Spec 0007, AC-17: logging is its own subpath, not a root export.
for (const name of ["createLogger", "consoleSink"]) {
  if (name in root) throw new Error(\`the root export carries \${name}\`);
}
const sink = fakeLogSink();
const logger: Logger = createLogger({
  sinks: [sink, consoleSink({ format: "json", write: () => {} })],
  context: () => ({ requestId: "r1" }),
});
logger.child({ module: "outside" }).info("hello", { token: "t" });
await logger.close();
const [entry] = sink.records;
console.log(entry?.message, entry?.fields.requestId, entry?.fields.token);
`;

type StepResult = { exitCode: number; stdout: string; stderr: string };

/** An error from a child step, carrying its output. */
class StepError extends Error {}

/** Runs one child step with a timeout and collects its output. */
async function run(label: string, cmd: string[], cwd: string): Promise<StepResult> {
  const started = performance.now();
  const child = Bun.spawn({ cmd, cwd, stdout: "pipe", stderr: "pipe", timeout: STEP_TIMEOUT_MS });
  const output = Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  const exitCode = await child.exited;
  // A grandchild (such as tsc under `bun run build`) can keep the pipes open after the
  // child is killed, so the output reads get a short grace instead of waiting forever.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const grace = new Promise<readonly [string, string]>((resolve) => {
    timer = setTimeout(() => resolve(["", "(output not collected)"]), 2_000);
  });
  const [stdout, stderr] = await Promise.race([output, grace]);
  clearTimeout(timer);
  if (child.signalCode !== null) {
    const timedOut = performance.now() - started >= STEP_TIMEOUT_MS;
    const reason = timedOut
      ? `was stopped after the ${STEP_TIMEOUT_MS / 1000} s timeout (${child.signalCode})`
      : `was killed by ${child.signalCode}`;
    throw new StepError(`${label} ${reason}:\n${stdout}${stderr}`);
  }
  return { exitCode, stdout, stderr };
}

/** Runs a step that must exit 0. */
async function required(label: string, cmd: string[], cwd: string): Promise<StepResult> {
  const result = await run(label, cmd, cwd);
  if (result.exitCode !== 0) {
    throw new StepError(
      `${label} failed (exit ${result.exitCode}):\n${result.stdout}${result.stderr}`,
    );
  }
  return result;
}

const failures: string[] = [];

function expectOutput(label: string, stdout: string) {
  const output = stdout.trimEnd();
  if (output === EXPECTED_OUTPUT) {
    console.log(`ok   ${label} printed ${JSON.stringify(output)}`);
  } else {
    failures.push(
      `${label} printed ${JSON.stringify(output)}, expected ${JSON.stringify(EXPECTED_OUTPUT)}`,
    );
  }
}

/** AC-1: the built http declarations name only Web types and Ala's own types. */
async function checkVendorNames() {
  const files = (
    await Array.fromAsync(new Bun.Glob("**/*.d.ts").scan({ cwd: join(alaJsDir, "dist/http") }))
  ).toSorted();
  if (files.length === 0) {
    failures.push("no dist/http/*.d.ts was built");
    return;
  }
  const hits: string[] = [];
  for (const file of files) {
    const lines = (await Bun.file(join(alaJsDir, "dist/http", file)).text()).split("\n");
    lines.forEach((line, index) => {
      if (VENDOR_PATTERN.test(line) || VENDOR_MODULE.test(line))
        hits.push(`dist/http/${file}:${index + 1}: ${line.trim()}`);
    });
  }
  if (hits.length === 0) {
    console.log(`ok   ${files.length} dist/http declaration files name no vendor type`);
  } else {
    failures.push(`vendor names in the http declarations:\n  ${hits.join("\n  ")}`);
  }
}

const dir = await mkdtemp(join(tmpdir(), "ala-outside-view-"));
try {
  console.log("step build: bun run build");
  await required("bun run build", [bun, "run", "build"], root);
  await checkVendorNames();

  console.log(`step pack: ala-js into ${dir}`);
  await required("bun pm pack", [bun, "pm", "pack", "--destination", dir], alaJsDir);
  const tarballs = (
    await Array.fromAsync(new Bun.Glob("ala-js-*.tgz").scan({ cwd: dir }))
  ).toSorted();
  const tarball = tarballs.at(-1);
  if (tarball === undefined) throw new Error(`bun pm pack wrote no ala-js tarball into ${dir}`);

  await Bun.write(join(dir, "package.json"), JSON.stringify(appPackage(tarball), null, 2));
  await Bun.write(join(dir, "tsconfig.json"), JSON.stringify(appTsconfig, null, 2));
  await Bun.write(join(dir, "index.ts"), appSource);

  console.log("step install: the tarball and @types/bun");
  await required("bun install", [bun, "install"], dir);

  expectOutput("bun index.ts", (await required("bun index.ts", [bun, "index.ts"], dir)).stdout);

  const check = await run("bun check", [bun, "check"], dir);
  if (check.exitCode === 0) {
    console.log("ok   bun check passed with a strict app tsconfig");
  } else {
    failures.push(`bun check failed (exit ${check.exitCode}):\n${check.stdout}${check.stderr}`);
  }

  const executable = join(dir, process.platform === "win32" ? "app.exe" : "app");
  await required(
    "bun build --compile",
    [bun, "build", "--compile", "index.ts", "--outfile", executable],
    dir,
  );
  expectOutput(
    "compiled executable",
    (await required("compiled executable", [executable], dir)).stdout,
  );
} catch (error) {
  failures.push(error instanceof Error ? error.message : String(error));
} finally {
  await rm(dir, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`outside view failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("outside view passed");
