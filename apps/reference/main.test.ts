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
});
