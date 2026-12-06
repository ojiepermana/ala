// The log sink suite can fail (spec 0007, AC-13): each broken sink makes the matching rule
// reject, the same way conformance/http-engine.test.ts proves the engine suite.

import { describe, expect, test } from "bun:test";
import type { LogRecord, LogSink } from "../../logging/index.ts";
import { LOG_SINK_CHECKS, type LogSinkUnderTest } from "./log-sink.ts";

const check = (prefix: string) => LOG_SINK_CHECKS.find((rule) => rule.name.startsWith(prefix))!;

/** A healthy sink that counts writes, for comparison. */
function counting(): LogSinkUnderTest {
  let count = 0;
  return { sink: { write: () => void count++ }, written: () => count };
}

describe("logSinkConformance rules reject a broken sink", () => {
  test("every rule passes for a healthy sink", async () => {
    for (const rule of LOG_SINK_CHECKS) await rule.run(counting);
  });

  test("S1 and S4: a sink that mutates the frozen record fails", async () => {
    const mutating: LogSink = {
      write(record: LogRecord) {
        (record as { message: string }).message = "changed";
      },
    };
    await expect(check("S1").run(() => ({ sink: mutating, written: () => 0 }))).rejects.toThrow();
  });

  test("S2: a sink that loses a write fails", async () => {
    let count = 0;
    const lossy: LogSink = {
      write: () => {
        count++;
      },
    };
    await expect(
      check("S2").run(() => ({ sink: lossy, written: () => Math.max(0, count - 1) })),
    ).rejects.toThrow();
  });

  test("S3: a sink whose flush does not wait for buffered writes fails", async () => {
    let count = 0;
    const lazy: LogSink = {
      write: () => {
        setTimeout(() => count++, 20);
      },
      flush: () => {},
    };
    await expect(check("S3").run(() => ({ sink: lazy, written: () => count }))).rejects.toThrow();
  });

  // Review finding (2026-12-06): flush alone must make the count right.
  test("S3: an async sink whose flush does nothing fails, even though its writes resolve", async () => {
    let count = 0;
    const deferred: LogSink = {
      write: () => Bun.sleep(20).then(() => void count++),
      flush: () => {},
    };
    await expect(
      check("S3").run(() => ({ sink: deferred, written: () => count })),
    ).rejects.toThrow();
  });

  test("S5: a sink whose second close throws fails", async () => {
    let closed = false;
    const once: LogSink = {
      write: () => {},
      close() {
        if (closed) throw new Error("already closed");
        closed = true;
      },
    };
    await expect(check("S5").run(() => ({ sink: once, written: () => 0 }))).rejects.toThrow(
      "already closed",
    );
  });
});

test("ala-js/testing does not export the internal rule list", async () => {
  const testing = await import("../index.ts");
  expect("LOG_SINK_CHECKS" in testing).toBe(false);
});

test("the suite reaches the logging folder through import type only", async () => {
  const source = await Bun.file(new URL("./log-sink.ts", import.meta.url)).text();
  const imports = source.split("\n").filter((line) => line.includes('"../../logging/'));
  expect(imports.length).toBeGreaterThan(0);
  for (const line of imports) expect(line).toStartWith("import type ");
});
