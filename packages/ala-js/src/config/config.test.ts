// loadConfig, readEnvironment, and secret values (spec 0006, AC-1 to AC-8, AC-19).
// Schemas are hand written Standard Schemas, because ala-js imports no validator.

import { describe, expect, mock, test } from "bun:test";
import { inspect } from "node:util";
import {
  ConfigError,
  isSecret,
  loadConfig,
  readEnvironment,
  secret,
  secretList,
  type StandardSchemaV1,
} from "./index.ts";

type Issue = StandardSchemaV1.Issue;
type Env = Record<string, string | undefined>;

/** A schema built from a validate function over the record. */
function schemaOf<T>(
  validate: (record: Env) => { value: T } | { issues: readonly Issue[] },
): StandardSchemaV1<unknown, T> {
  return {
    "~standard": { version: 1, vendor: "test", validate: (value) => validate(value as Env) },
  };
}

/** PORT defaults to 3000 and must be digits. */
const portSchema = schemaOf((record) => {
  const port = record["PORT"] ?? "3000";
  return /^[0-9]+$/.test(port)
    ? { value: { PORT: Number(port) } }
    : { issues: [{ message: "must be digits", path: ["PORT"] }] };
});

/** Reports one issue per entry, in order. */
const failing = (...issues: Issue[]) => schemaOf(() => ({ issues }));

function errorOf(run: () => unknown): ConfigError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    return error as ConfigError;
  }
  throw new Error("expected a ConfigError");
}

describe("loadConfig: load (AC-1, AC-2)", () => {
  test("validates, maps once, and deep freezes plain objects and arrays", () => {
    const map = mock((values: { PORT: number }, context: { environment: string }) => ({
      http: { port: values.PORT },
      list: [{ a: 1 }],
      environment: context.environment,
      when: new Date(0),
    }));
    const config = loadConfig({ schema: portSchema, map, env: { PORT: "8080" } });
    expect(map).toHaveBeenCalledTimes(1);
    expect(config.http.port).toBe(8080);
    expect(config.environment).toBe("development");
    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.http)).toBe(true);
    expect(Object.isFrozen(config.list)).toBe(true);
    expect(Object.isFrozen(config.list[0])).toBe(true);
    expect(Object.isFrozen(config.when)).toBe(false);
  });

  test("a cycle does not loop", () => {
    const config = loadConfig({
      schema: portSchema,
      env: {},
      map: () => {
        const node: { self?: unknown } = {};
        node.self = node;
        return node;
      },
    });
    expect(Object.isFrozen(config)).toBe(true);
  });

  test("with env it reads only that record, and never changes it", () => {
    const seen: Env[] = [];
    const schema = schemaOf((record) => {
      seen.push(record);
      return { value: record };
    });
    const env = Object.freeze({ ONLY: "yes" });
    loadConfig({ schema, env, map: (values) => values });
    expect(seen[0]).toEqual({ ONLY: "yes" });
    expect(seen[0]).not.toBe(env);
  });

  test("without env it reads Bun.env", () => {
    const schema = schemaOf((record) => ({ value: record["ALA_CONFIG_PROBE"] }));
    Bun.env["ALA_CONFIG_PROBE"] = "from-bun-env";
    try {
      expect(loadConfig({ schema, map: (value) => value })).toBe("from-bun-env");
    } finally {
      delete Bun.env["ALA_CONFIG_PROBE"];
    }
  });

  test("an empty value counts as unset, so the default applies", () => {
    expect(loadConfig({ schema: portSchema, env: { PORT: "" }, map: (v) => v.PORT })).toBe(3000);
  });

  test("a variable named __proto__ stays a plain key", () => {
    const schema = schemaOf((record) => ({ value: Object.hasOwn(record, "__proto__") }));
    expect(loadConfig({ schema, env: JSON.parse('{"__proto__":"x"}'), map: (v) => v })).toBe(true);
  });

  test("only loadConfig and readEnvironment read Bun.env, and only when called", async () => {
    // Bun.env cannot be replaced by a spy, so this pins the source instead: the
    // two reads sit in a parameter default and inside the function body.
    const readers: string[] = [];
    for (const dir of ["config", "signing", "support"]) {
      const glob = new Bun.Glob("*.ts");
      for await (const file of glob.scan({ cwd: `${import.meta.dir}/../${dir}` })) {
        if (file.endsWith(".test.ts")) continue;
        const text = await Bun.file(`${import.meta.dir}/../${dir}/${file}`).text();
        expect(text).not.toContain("process.env");
        const code = text.replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, "");
        if (code.includes("Bun.env")) readers.push(`${dir}/${file}`);
      }
    }
    expect(readers.toSorted()).toEqual(["config/environment.ts", "config/load.ts"]);
    const load = await Bun.file(`${import.meta.dir}/load.ts`).text();
    expect(load).toContain("const record = withoutEmpty(options.env ?? Bun.env);");
    const environment = await Bun.file(`${import.meta.dir}/environment.ts`).text();
    expect(environment).toMatch(/env: Readonly<Record<string, string \| undefined>> = Bun\.env,/);
  });
});

describe("loadConfig: issues (AC-3)", () => {
  test("every setting at once, one line each, in validator order, and map is not called", () => {
    const map = mock(() => ({}));
    const error = errorOf(() =>
      loadConfig({
        schema: failing(
          { message: "must be digits.", path: ["PORT"] },
          { message: "must not be blank.", path: [{ key: "HOST" }] },
          { message: "second issue for PORT.", path: ["PORT"] },
          { message: "needs at least one", path: ["LIST", 1] },
        ),
        map,
        env: {},
      }),
    );
    expect(map).not.toHaveBeenCalled();
    expect(error.code).toBe("invalid");
    expect(error.name).toBe("ConfigError");
    expect(error.message).toBe(
      "Invalid configuration:\n  PORT: must be digits.\n  HOST: must not be blank.\n  LIST: needs at least one.",
    );
    expect(error.issues).toEqual([
      { name: "PORT", message: "must be digits." },
      { name: "HOST", message: "must not be blank." },
      { name: "LIST", message: "needs at least one." },
    ]);
  });

  test("no path or an empty path is named config, and ! or ? keep their ending", () => {
    const error = errorOf(() =>
      loadConfig({ schema: failing({ message: "bad!" }), map: () => 0, env: {} }),
    );
    expect(error.message).toBe("Invalid configuration:\n  config: bad!");
    const empty = errorOf(() =>
      loadConfig({ schema: failing({ message: "why?", path: [] }), map: () => 0, env: {} }),
    );
    expect(empty.message).toBe("Invalid configuration:\n  config: why?");
  });

  test("an empty issues array still fails", () => {
    const error = errorOf(() => loadConfig({ schema: failing(), map: () => 0, env: {} }));
    expect(error.message).toBe("Invalid configuration:\n  config: is invalid.");
    expect(error.issues).toEqual([{ name: "config", message: "is invalid." }]);
  });
});

describe("loadConfig: scrubbing (AC-4)", () => {
  test("the received value of the setting is replaced, raw and JSON escaped", () => {
    const value = 'abc"def-ghi';
    const error = errorOf(() =>
      loadConfig({
        schema: failing({
          message: `Invalid format: Expected digits but received "${value}" (${JSON.stringify(value)})`,
          path: ["PORT"],
        }),
        map: () => 0,
        env: { PORT: value },
      }),
    );
    expect(error.message).toBe(
      'Invalid configuration:\n  PORT: Invalid format: Expected digits but received "[redacted]" ("[redacted]").',
    );
  });

  test("every secret value is scrubbed from another setting's message, longest first", () => {
    const error = errorOf(() =>
      loadConfig({
        schema: failing({ message: "saw sk-1234567890 and sk-1234 and abc", path: ["MODE"] }),
        map: () => 0,
        env: { MODE: "abc", API_TOKEN: "sk-1234", OTHER_SECRET: "sk-1234567890" },
      }),
    );
    // "abc" is shorter than 4 characters, so it is left alone.
    expect(error.message).toBe(
      "Invalid configuration:\n  MODE: saw [redacted] and [redacted] and abc.",
    );
  });
});

describe("loadConfig: secret settings (AC-5)", () => {
  const names = ["STRIPE_SIGNING", "STRIPE_TOKEN", "DATABASE_URL", "DB_PASS", "SENTRY_DSN"];

  test.each(names)("%s prints fixed text when unset and when wrong", (name) => {
    const schema = failing({ message: "received hunter22-value", path: [name] });
    const options = { schema, map: () => 0, secrets: ["STRIPE_SIGNING"] };
    expect(errorOf(() => loadConfig({ ...options, env: {} })).message).toBe(
      `Invalid configuration:\n  ${name}: is missing.`,
    );
    expect(
      errorOf(() => loadConfig({ ...options, env: { [name]: "hunter22-value" } })).message,
    ).toBe(`Invalid configuration:\n  ${name}: is invalid.`);
  });

  test("an empty value of a secret setting is missing, not invalid (AC-2)", () => {
    const error = errorOf(() =>
      loadConfig({
        schema: failing({ message: "received nothing", path: ["DB_PASS"] }),
        map: () => 0,
        env: { DB_PASS: "" },
      }),
    );
    expect(error.message).toBe("Invalid configuration:\n  DB_PASS: is missing.");
  });

  test("a deeper path keeps the setting name", () => {
    const error = errorOf(() =>
      loadConfig({
        schema: failing({ message: "bad", path: ["API_TOKENS", 1] }),
        map: () => 0,
        env: { API_TOKENS: "a,b" },
      }),
    );
    expect(error.message).toBe("Invalid configuration:\n  API_TOKENS: is invalid.");
  });

  test("URL is secret only at the end of a name", () => {
    const error = errorOf(() =>
      loadConfig({
        schema: failing({ message: "bad", path: ["URL_STYLE"] }),
        map: () => 0,
        env: {},
      }),
    );
    expect(error.message).toBe("Invalid configuration:\n  URL_STYLE: bad.");
  });
});

describe("loadConfig: environment (AC-6)", () => {
  test.each([
    [undefined, "development"],
    ["", "development"],
    ["development", "development"],
    ["test", "test"],
    ["production", "production"],
  ])("NODE_ENV %p gives %p", (value, expected) => {
    const env = { NODE_ENV: value };
    expect(loadConfig({ schema: portSchema, env, map: (_, c) => c.environment })).toBe(
      expected as "development",
    );
    expect(readEnvironment(env)).toBe(expected as "development");
  });

  test("an unknown NODE_ENV is the first line, together with the schema issues", () => {
    const error = errorOf(() =>
      loadConfig({ schema: portSchema, map: () => 0, env: { NODE_ENV: "staging", PORT: "x" } }),
    );
    expect(error.message).toBe(
      "Invalid configuration:\n  NODE_ENV: must be development, test, or production.\n  PORT: must be digits.",
    );
  });

  test("NODE_ENV is case sensitive, and readEnvironment throws the same error", () => {
    const error = errorOf(() => readEnvironment({ NODE_ENV: "Production" }));
    expect(error.message).toBe(
      "Invalid configuration:\n  NODE_ENV: must be development, test, or production.",
    );
  });

  test("readEnvironment defaults to Bun.env (test under bun test)", () => {
    expect(readEnvironment()).toBe("test");
  });
});

describe("loadConfig: synchronous and thrown (AC-7, AC-19)", () => {
  test("an async schema throws async_schema, and its later rejection is handled", async () => {
    const rejecting = Promise.reject(new Error("late"));
    const schema: StandardSchemaV1 = {
      "~standard": { version: 1, vendor: "test", validate: () => rejecting },
    };
    const error = errorOf(() => loadConfig({ schema, map: () => 0, env: {} }));
    expect(error.code).toBe("async_schema");
    expect(error.message).toBe("Invalid configuration: the schema must validate synchronously.");
    expect(error.issues).toEqual([]);
    // No unhandled rejection reaches the test runner.
    await Bun.sleep(1);
  });

  test("a schema that throws gives schema_threw with the class name and no value", () => {
    const schema = schemaOf((record): never => {
      throw new TypeError(`cannot read ${record["SECRET_THING"]}`);
    });
    const error = errorOf(() =>
      loadConfig({ schema, map: () => 0, env: { SECRET_THING: "hunter22" } }),
    );
    expect(error.code).toBe("schema_threw");
    expect(error.message).toBe(
      "Invalid configuration: the schema threw while validating (TypeError).",
    );
    expect(error.cause).toBeUndefined();
    expect(error.issues).toEqual([]);
  });

  test("a thrown non Error gets no class name", () => {
    const schema = schemaOf((): never => {
      throw "hunter22";
    });
    expect(errorOf(() => loadConfig({ schema, map: () => 0, env: {} })).message).toBe(
      "Invalid configuration: the schema threw while validating.",
    );
  });

  test("a map that throws gives map_threw with the class name and no value", () => {
    const error = errorOf(() =>
      loadConfig({ schema: portSchema, env: {}, map: () => JSON.parse("{hunter22") }),
    );
    expect(error.code).toBe("map_threw");
    expect(error.message).toBe("Invalid configuration: the map function threw (SyntaxError).");
    expect(error.message).not.toContain("hunter22");
    expect(error.cause).toBeUndefined();
  });
});

/** A schema whose validate returns `result` as it is, however malformed. */
const raw = (result: unknown) =>
  ({ "~standard": { version: 1, vendor: "test", validate: () => result } }) as StandardSchemaV1;

describe("loadConfig: malformed validator output (review 2026-12-06)", () => {
  test.each([
    ["undefined", undefined],
    ["null", null],
    ["a string", "ok"],
  ])("a result that is %s fails as config: is invalid.", (_label, result) => {
    const map = mock(() => 0);
    const error = errorOf(() => loadConfig({ schema: raw(result), map, env: {} }));
    expect(error.code).toBe("invalid");
    expect(error.message).toBe("Invalid configuration:\n  config: is invalid.");
    expect(map).not.toHaveBeenCalled();
  });

  test("an issue that is null, or has no string message, prints fixed text", () => {
    const error = errorOf(() =>
      loadConfig({
        schema: raw({ issues: [null, { message: 42, path: ["PORT"] }, { path: ["HOST"] }] }),
        map: () => 0,
        env: {},
      }),
    );
    expect(error.message).toBe(
      "Invalid configuration:\n  config: is invalid.\n  PORT: is invalid.\n  HOST: is invalid.",
    );
  });

  test("getters that throw a value never reach the message", () => {
    const leak = ["hunter", "22-secret"].join("");
    const thrower = () => {
      throw new Error(leak);
    };
    const issue = {
      get message() {
        return thrower();
      },
      path: ["MODE"],
    };
    const badPath = {
      message: "bad",
      get path() {
        return thrower();
      },
    };
    const error = errorOf(() =>
      loadConfig({ schema: raw({ issues: [issue, badPath] }), map: () => 0, env: { MODE: leak } }),
    );
    expect(error.code).toBe("invalid");
    expect(error.message).toBe("Invalid configuration:\n  MODE: is invalid.\n  config: bad.");
    expect(error.message).not.toContain(leak);
    const issuesGetter = {
      get issues() {
        return thrower();
      },
    };
    const whole = errorOf(() => loadConfig({ schema: raw(issuesGetter), map: () => 0, env: {} }));
    expect(whole.message).toBe("Invalid configuration:\n  config: is invalid.");
  });
});

describe("loadConfig: async map (review 2026-12-06)", () => {
  test("a map that returns a promise throws async_map, and its later rejection is handled", async () => {
    let unhandled = 0;
    const onUnhandled = () => unhandled++;
    process.on("unhandledRejection", onUnhandled);
    try {
      const error = errorOf(() =>
        loadConfig({
          schema: portSchema,
          map: () => Promise.reject(new Error("later")),
          env: {},
        }),
      );
      expect(error.code).toBe("async_map");
      expect(error.message).toBe(
        "Invalid configuration: the map function must return synchronously.",
      );
      expect(error.issues).toEqual([]);
      await Bun.sleep(10);
      expect(unhandled).toBe(0);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});

describe("secret values (AC-8)", () => {
  const value = ["hunter", "22"].join("");

  test("every printing path hides the value, and only reveal returns it", () => {
    const wrapped = secret(value);
    expect(`${wrapped}`).toBe("[redacted]");
    expect(String(wrapped)).toBe("[redacted]");
    expect(JSON.stringify({ wrapped })).toBe('{"wrapped":"[redacted]"}');
    expect(Bun.inspect(wrapped)).toBe("Secret([redacted])");
    expect(inspect(wrapped)).toBe("Secret([redacted])");
    expect(Bun.inspect({ nested: { wrapped } })).not.toContain(value);
    expect(JSON.stringify(structuredClone(wrapped))).not.toContain(value);
    expect(wrapped.reveal()).toBe(value);
    expect(Object.isFrozen(wrapped)).toBe(true);
  });

  test("an Error with a secret cause hides it", () => {
    const error = new Error("boom", { cause: secret(value) });
    expect(Bun.inspect(error)).not.toContain(value);
    expect(inspect(error)).not.toContain(value);
    expect(inspect(error)).toContain("Secret([redacted])");
  });

  test("console.log writes Secret([redacted]) to stdout and never the value", async () => {
    const script = `const { secret } = await import(${JSON.stringify(import.meta.resolve("./index.ts"))});
const s = secret(["hunter", "22"].join(""));
console.log(s);
console.log({ nested: { s } });
console.log(new Error("boom", { cause: s }));`;
    const child = Bun.spawn([process.execPath, "-e", script], { stdout: "pipe", stderr: "pipe" });
    const out =
      (await new Response(child.stdout).text()) + (await new Response(child.stderr).text());
    expect(await child.exited).toBe(0);
    expect(out).toContain("Secret([redacted])");
    expect(out).not.toContain(value);
  });

  test("secret of a Secret is the same object, and isSecret tells them apart", () => {
    const wrapped = secret(value);
    expect(secret(wrapped)).toBe(wrapped);
    expect(isSecret(wrapped)).toBe(true);
    expect(isSecret({ reveal: () => value })).toBe(false);
    expect(isSecret(value)).toBe(false);
    expect(isSecret(null)).toBe(false);
  });

  test("secretList splits, trims, drops empty parts, and wraps", () => {
    const list = secretList(" a , ,b,, c ");
    expect(list.map((part) => part.reveal())).toEqual(["a", "b", "c"]);
    expect(list.every(isSecret)).toBe(true);
    expect(secretList(undefined)).toEqual([]);
    expect(secretList("")).toEqual([]);
  });
});
