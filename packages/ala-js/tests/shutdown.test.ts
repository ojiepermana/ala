// Graceful shutdown on a stop signal (spec 0004, AC-12). Each test spawns the
// fixture app in its own process, because the signal path exits the process.
// Skipped on Windows, where these signals do not exist in the same form.

import { describe, expect, test } from "bun:test";
import { join } from "node:path";

const fixture = join(import.meta.dir, "fixtures/shutdown-app.ts");

/** Reads a child's stdout line by line, so a test can wait for a given line. */
function lines(stream: ReadableStream<Uint8Array>) {
  const seen: string[] = [];
  const waiters: { match: (line: string) => boolean; resolve: (line: string) => void }[] = [];
  void (async () => {
    let buffer = "";
    const decoder = new TextDecoder();
    for await (const chunk of stream) {
      buffer += decoder.decode(chunk, { stream: true });
      let index: number;
      while ((index = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 1);
        seen.push(line);
        for (const waiter of waiters.filter((w) => w.match(line))) {
          waiters.splice(waiters.indexOf(waiter), 1);
          waiter.resolve(line);
        }
      }
    }
  })();
  return {
    seen,
    next(match: (line: string) => boolean): Promise<string> {
      const found = seen.find(match);
      if (found !== undefined) return Promise.resolve(found);
      return new Promise((resolve) => waiters.push({ match, resolve }));
    },
  };
}

async function start(...args: string[]) {
  const child = Bun.spawn({
    cmd: [process.execPath, fixture, ...args],
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    timeout: 20_000,
  });
  const out = lines(child.stdout);
  const ready = await out.next((line) => line.startsWith("ready "));
  const url = new URL("hold", ready.slice("ready ".length));
  const held = fetch(url).then(async (response) => ({
    status: response.status,
    body: (await response.json()) as { done: boolean; padding: string },
  }));
  await out.next((line) => line === "held");
  return { child, out, held };
}

describe.skipIf(process.platform === "win32")("shutdown on a stop signal (AC-12)", () => {
  test("SIGTERM finishes the request in flight, runs stop hooks in reverse, and exits 0", async () => {
    const { child, out, held } = await start();
    child.kill("SIGTERM");
    await out.next((line) => line === "signal");
    child.stdin.write("release\n");
    await child.stdin.flush();
    const answer = await held;
    expect(answer.status).toBe(200);
    expect(answer.body.done).toBe(true);
    expect(answer.body.padding).toHaveLength(4096);
    expect(await child.exited).toBe(0);
    expect(out.seen.filter((line) => line.startsWith("stop "))).toEqual([
      "stop second",
      "stop holder",
    ]);
  });

  test("SIGINT does the same", async () => {
    const { child, out, held } = await start();
    child.kill("SIGINT");
    await out.next((line) => line === "signal");
    child.stdin.write("release\n");
    await child.stdin.flush();
    expect((await held).status).toBe(200);
    expect(await child.exited).toBe(0);
  });

  test("a failing stop hook is logged, the rest still run, and the exit code is 1", async () => {
    const { child, out, held } = await start("--fail-stop");
    const stderr = new Response(child.stderr).text();
    child.kill("SIGTERM");
    child.stdin.write("release\n");
    await child.stdin.flush();
    await held;
    expect(await child.exited).toBe(1);
    expect(out.seen).toContain("stop holder");
    expect(await stderr).toContain("second stop failed");
  });

  // Spec 0007, AC-14: the failure goes to the logger, which is flushed before exit.
  test("with a logger, a stop failure is logged and flushed before exit", async () => {
    const { child, out, held } = await start("--fail-stop", "--logger");
    const stderr = new Response(child.stderr).text();
    child.kill("SIGTERM");
    child.stdin.write("release\n");
    await child.stdin.flush();
    await held;
    expect(await child.exited).toBe(1);
    // The pipe may still hold the last line when the exit code arrives; wait a moment for it.
    await Promise.race([out.next((line) => line.startsWith("logged ")), Bun.sleep(2_000)]);
    expect(out.seen).toContain("logged Stop step failed. second stop failed");
    expect(await stderr).not.toContain("second stop failed");
  });

  // Spec 0008, AC-10: a booted app records its own stop failures, once each, before it closes
  // the logger; serve neither records them again nor flushes the closed logger.
  test("a booted app logs each stop failure once and exits 1", async () => {
    const { child, out, held } = await start("--boot", "--fail-stop");
    const stderr = new Response(child.stderr).text();
    child.kill("SIGTERM");
    child.stdin.write("release\n");
    await child.stdin.flush();
    await held;
    expect(await child.exited).toBe(1);
    await Promise.race([
      out.next((line) => line === "logged Stop step failed. res stop failed"),
      Bun.sleep(2_000),
    ]);
    expect(out.seen.filter((line) => line.startsWith("stop "))).toEqual([
      "stop second",
      "stop holder",
      "stop res",
    ]);
    expect(out.seen.filter((line) => line.startsWith("logged "))).toEqual([
      "logged Stop step failed. second stop failed",
      "logged Stop step failed. res stop failed",
    ]);
    expect(await stderr).not.toContain("stop failed");
  });

  test("a second signal while stopping exits at once with code 1", async () => {
    const { child, out, held } = await start();
    held.catch(() => {});
    child.kill("SIGTERM");
    await out.next((line) => line === "signal");
    child.kill("SIGTERM");
    expect(await child.exited).toBe(1);
    expect(out.seen.some((line) => line.startsWith("stop "))).toBe(false);
  });

  test("a clean stop under the default limit writes no timeout record", async () => {
    const { child, held } = await start();
    const stderr = new Response(child.stderr).text();
    child.kill("SIGTERM");
    child.stdin.write("release\n");
    await child.stdin.flush();
    await held;
    expect(await child.exited).toBe(0);
    expect(await stderr).not.toContain("Shutdown");
  });
});

/** Lets the fixture's held request finish. */
async function release(child: Awaited<ReturnType<typeof start>>["child"]) {
  child.stdin.write("release\n");
  await child.stdin.flush();
}

// Spec 0008, AC-11: a shutdown that does not finish within stopTimeout exits 1 and names the step.
describe.skipIf(process.platform === "win32")("bounded shutdown (AC-11)", () => {
  test("a stop hook that never settles is cut at stopTimeout, naming the module", async () => {
    const { child, out, held } = await start("--hang-stop", "--stop-timeout=200");
    const stderr = new Response(child.stderr).text();
    const started = performance.now();
    child.kill("SIGTERM");
    await release(child);
    expect((await held).status).toBe(200);
    expect(await child.exited).toBe(1);
    expect(performance.now() - started).toBeLessThan(5_000);
    expect(out.seen).toContain("stop hanger");
    expect(await stderr).toContain(
      'Shutdown did not finish in 200 ms. Still running: module "hanger".',
    );
  });

  test("with a logger the timeout is a log record with the step", async () => {
    const { child, out, held } = await start("--hang-stop", "--stop-timeout=200", "--logger");
    child.kill("SIGTERM");
    await release(child);
    await held;
    expect(await child.exited).toBe(1);
    await Promise.race([out.next((line) => line.startsWith("logged ")), Bun.sleep(2_000)]);
    expect(out.seen).toContain('logged Shutdown timed out. module "hanger"');
  });

  test("a flush that never settles still exits within the limit", async () => {
    const { child, out, held } = await start("--hang-flush", "--fail-stop", "--stop-timeout=300");
    const started = performance.now();
    child.kill("SIGTERM");
    await release(child);
    await held;
    expect(await child.exited).toBe(1);
    // The limit, plus at most 1000 ms for the timeout record's own flush, plus process overhead.
    expect(performance.now() - started).toBeLessThan(5_000);
    await Promise.race([
      out.next((line) => line === "logged Shutdown timed out. flush"),
      Bun.sleep(2_000),
    ]);
    expect(out.seen).toContain("logged Stop step failed. second stop failed");
    expect(out.seen).toContain("logged Shutdown timed out. flush");
  });

  test("stopTimeout false waits; a second signal still exits 1 at once", async () => {
    const { child, out, held } = await start("--hang-stop", "--stop-timeout=false");
    const stderr = new Response(child.stderr).text();
    child.kill("SIGTERM");
    await release(child);
    await held;
    await out.next((line) => line === "stop hanger");
    await Bun.sleep(300);
    expect(child.exitCode).toBeNull();
    child.kill("SIGTERM");
    expect(await child.exited).toBe(1);
    expect(await stderr).not.toContain("Shutdown");
  });
});
