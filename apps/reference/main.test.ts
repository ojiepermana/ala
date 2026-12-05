// Boot with one command (spec 0004, AC-1 and AC-11): spawn the real entry
// point from the repository root, as the README says to run it.

import { describe, expect, test } from "bun:test";
import { join } from "node:path";

const root = join(import.meta.dir, "../..");

function boot(env: Record<string, string>) {
  return Bun.spawn({
    cmd: [process.execPath, "apps/reference/main.ts"],
    cwd: root,
    env: { ...process.env, PORT: "", HOST: "", ...env },
    stdout: "pipe",
    stderr: "pipe",
    timeout: 20_000,
  });
}

/** The first line of a stream. */
async function firstLine(stream: ReadableStream<Uint8Array>): Promise<string> {
  const decoder = new TextDecoder();
  let text = "";
  for await (const chunk of stream) {
    text += decoder.decode(chunk, { stream: true });
    if (text.includes("\n")) break;
  }
  return text.slice(0, text.indexOf("\n"));
}

describe("bun apps/reference/main.ts", () => {
  test.skipIf(process.platform === "win32")(
    "prints one Listening line with the real port, serves, and stops on SIGINT",
    async () => {
      const child = boot({ PORT: "0" });
      const line = await firstLine(child.stdout);
      expect(line).toMatch(/^Listening on http:\/\/127\.0\.0\.1:\d+\/$/);
      expect(line).not.toEndWith(":0/");
      const url = new URL(line.slice("Listening on ".length));
      const response = await fetch(new URL("employees", url), {
        method: "POST",
        body: '{"name":"Sam"}',
      });
      expect(response.status).toBe(201);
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
      "Invalid configuration: PORT must be a whole number from 0 to 65535.",
    );
  });

  test("a blank HOST prints its rule to stderr and exits 1", async () => {
    const child = boot({ HOST: "   " });
    const [stderr, code] = await Promise.all([new Response(child.stderr).text(), child.exited]);
    expect(code).toBe(1);
    expect(stderr.trim()).toBe("Invalid configuration: HOST must not be blank.");
  });

  test("an out of range PORT never echoes the value", async () => {
    const child = boot({ PORT: "99999" });
    const [stderr, code] = await Promise.all([new Response(child.stderr).text(), child.exited]);
    expect(code).toBe(1);
    expect(stderr).not.toContain("99999");
  });
});

// AC-9: importing app.ts builds the app but opens no port, so the process has
// nothing keeping it alive and exits on its own.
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
