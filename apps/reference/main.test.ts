// Boot with one command (spec 0004, AC-1 and AC-11; spec 0006, AC-17; spec 0007, AC-15):
// spawn the real entry point from the repository root, as the README says to run it.

import { describe, expect, test } from "bun:test";
import { join } from "node:path";

const root = join(import.meta.dir, "../..");

function boot(env: Record<string, string>) {
  return Bun.spawn({
    cmd: [process.execPath, "apps/reference/main.ts"],
    cwd: root,
    // Empty values count as unset, so a developer's shell cannot change the output.
    env: {
      ...process.env,
      PORT: "",
      HOST: "",
      APP_KEY: "",
      APP_PREVIOUS_KEYS: "",
      LOG_LEVEL: "",
      LOG_FORMAT: "",
      ...env,
    },
    stdout: "pipe",
    stderr: "pipe",
    timeout: 20_000,
  });
}

/**
 * Reads a stream line by line. It keeps one reader open for the whole test: cancelling the
 * stream would close the pipe, and the app's next log line would then end the process with
 * code 1 (spec 0007, "Consequences").
 */
function lines(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = "";
  return async function next(): Promise<string> {
    while (!text.includes("\n")) {
      const { done, value } = await reader.read();
      if (done) throw new Error(`the stream ended before a full line: ${JSON.stringify(text)}`);
      text += decoder.decode(value, { stream: true });
    }
    const line = text.slice(0, text.indexOf("\n"));
    text = text.slice(text.indexOf("\n") + 1);
    return line;
  };
}

describe("bun apps/reference/main.ts", () => {
  test.skipIf(process.platform === "win32")(
    "prints one Listening line with the real port, serves, logs, and stops on SIGINT",
    async () => {
      const child = boot({ PORT: "0" });
      const nextLine = lines(child.stdout);
      const line = await nextLine();
      expect(line).toMatch(/^Listening on http:\/\/127\.0\.0\.1:\d+\/$/);
      expect(line).not.toEndWith(":0/");
      const url = new URL(line.slice("Listening on ".length));
      const response = await fetch(new URL("employees", url), {
        method: "POST",
        body: '{"name":"Sam"}',
      });
      expect(response.status).toBe(201);
      const { id } = (await response.json()) as { id: number };

      // AC-15: stdout is a pipe, so the record is one JSON line with the request's id.
      const record = JSON.parse(await nextLine()) as Record<string, unknown>;
      expect(Object.keys(record)).toEqual([
        "time",
        "level",
        "message",
        "requestId",
        "module",
        "employeeId",
      ]);
      expect(record).toMatchObject({
        level: "info",
        message: "Employee created.",
        module: "employee",
        employeeId: id,
      });
      expect(record.requestId).toMatch(/^[0-9a-f-]{36}$/);
      child.kill("SIGINT");
      expect(await child.exited).toBe(0);
    },
  );

  test("a bad PORT prints the rule to stderr and exits 1 without a stack trace", async () => {
    const child = boot({ PORT: "abc" });
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    expect(code).toBe(1);
    expect(stdout).toBe("");
    expect(stderr.trim()).toBe(
      "Invalid configuration:\n  PORT: must be a whole number from 0 to 65535.",
    );
  });

  test("a blank HOST prints its rule to stderr and exits 1", async () => {
    const child = boot({ HOST: "   " });
    const [stderr, code] = await Promise.all([new Response(child.stderr).text(), child.exited]);
    expect(code).toBe(1);
    expect(stderr.trim()).toBe("Invalid configuration:\n  HOST: must not be blank.");
  });

  test("an out of range PORT never echoes the value", async () => {
    const child = boot({ PORT: "99999" });
    const [stderr, code] = await Promise.all([new Response(child.stderr).text(), child.exited]);
    expect(code).toBe(1);
    expect(stderr).not.toContain("99999");
  });

  // Spec 0007, AC-15: an invalid log setting stops startup through loadConfig.
  test.each([
    ["LOG_LEVEL", "loud", "must be one of trace, debug, info, warn, error, fatal, silent."],
    ["LOG_LEVEL", "INFO", "must be one of trace, debug, info, warn, error, fatal, silent."],
    ["LOG_FORMAT", "xml", "must be json or pretty."],
  ])("%s=%s prints its rule to stderr and exits 1", async (name, value, rule) => {
    const child = boot({ [name]: value });
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    expect(code).toBe(1);
    expect(stdout).toBe("");
    expect(stderr.trim()).toBe(`Invalid configuration:\n  ${name}: ${rule}`);
  });

  // Spec 0008, AC-13: serve fails after a good boot, so main.ts logs, stops the app, and exits 1.
  test.skipIf(process.platform === "win32")(
    "a taken port logs Startup failed. through the logger and exits 1",
    async () => {
      const taken = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response() });
      try {
        const child = boot({ PORT: String(taken.port), HOST: "127.0.0.1" });
        const [stdout, stderr, code] = await Promise.all([
          new Response(child.stdout).text(),
          new Response(child.stderr).text(),
          child.exited,
        ]);
        expect(code).toBe(1);
        expect(stdout).not.toContain("Listening on");
        const records = stdout
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line) as Record<string, unknown>);
        expect(records.map((record) => [record.level, record.message])).toEqual([
          ["fatal", "Startup failed."],
        ]);
        expect(stderr).not.toContain("    at ");
      } finally {
        await taken.stop(true);
      }
    },
  );

  // Spec 0008, AC-13: the startup failure goes through the configured logger, so it follows LOG_FORMAT.
  test.skipIf(process.platform === "win32")(
    "with LOG_FORMAT=pretty a taken port logs Startup failed. in the pretty format",
    async () => {
      const taken = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response() });
      try {
        const child = boot({ PORT: String(taken.port), HOST: "127.0.0.1", LOG_FORMAT: "pretty" });
        const [stdout, code] = await Promise.all([new Response(child.stdout).text(), child.exited]);
        expect(code).toBe(1);
        expect(stdout).not.toContain("Listening on");
        const first = stdout.split("\n")[0] ?? "";
        expect(first).toContain("FATAL Startup failed.");
        expect(first.startsWith("{")).toBe(false);
      } finally {
        await taken.stop(true);
      }
    },
  );

  // Spec 0006, AC-17: both names, neither value, no stack trace.
  test("a malformed APP_KEY and a bad PORT stop startup with one message", async () => {
    const child = boot({ APP_KEY: "base64:short-key-value", PORT: "abc" });
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    expect(code).toBe(1);
    expect(stdout).toBe("");
    expect(stderr.trim()).toBe(
      "Invalid configuration:\n  PORT: must be a whole number from 0 to 65535.\n  APP_KEY: is invalid.",
    );
    expect(stderr).not.toContain("short-key-value");
    expect(stderr).not.toContain("abc");
    expect(stderr).not.toContain("    at ");
  });
});

// AC-9: importing app.ts builds nothing and opens no port (since spec 0007, main.ts
// builds the app), so the process has nothing keeping it alive and exits on its own.
// Spec 0008, AC-7: the providers it defines run no setup on import either.
test("importing apps/reference/app.ts opens no port and exits by itself", async () => {
  const child = Bun.spawn({
    cmd: [process.execPath, "-e", 'await import("./apps/reference/app.ts")'],
    cwd: root,
    stdout: "pipe",
    stderr: "pipe",
    timeout: 10_000,
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  expect(child.signalCode).toBeNull();
  expect(code).toBe(0);
  expect(stdout).toBe("");
  expect(stderr).toBe("");
});
