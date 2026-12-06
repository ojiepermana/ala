// createLogger (spec 0007, AC-1 to AC-5, AC-11, AC-12).

import { describe, expect, spyOn, test } from "bun:test";
import { fakeLogSink } from "../testing/index.ts";
import type { LogRecord, LogSink } from "./index.ts";
import { LOG_LEVELS, consoleSink, createLogger, isLogThreshold } from "./index.ts";

const now = () => 1_700_000_000_000;

describe("create and write (AC-1, AC-3)", () => {
  test("one call builds one frozen record and hands the same object to every sink in order", () => {
    const order: string[] = [];
    const seen: LogRecord[] = [];
    const sink = (name: string): LogSink => ({
      write(record) {
        order.push(name);
        seen.push(record);
      },
    });
    const log = createLogger({ sinks: [sink("a"), sink("b")], now });
    expect(log.info("Hello.", { user: 7 })).toBeUndefined();
    expect(order).toEqual(["a", "b"]);
    expect(seen[0]).toBe(seen[1]!);
    expect(seen[0]).toEqual({ time: now(), level: "info", message: "Hello.", fields: { user: 7 } });
    expect(Object.isFrozen(seen[0])).toBe(true);
    expect(Object.isFrozen(seen[0]!.fields)).toBe(true);
    expect(Object.getPrototypeOf(seen[0]!.fields)).toBeNull();
  });

  test("the logger is frozen and an empty sink list writes nothing", () => {
    const log = createLogger({ sinks: [] });
    expect(Object.isFrozen(log)).toBe(true);
    expect(() => log.fatal("x")).not.toThrow();
  });

  test("the sinks and redact lists are copied", () => {
    const fake = fakeLogSink();
    const other = fakeLogSink();
    const sinks: LogSink[] = [fake];
    const redact = ["pin"];
    const log = createLogger({ sinks, redact, now });
    sinks.push(other);
    redact.push("name");
    log.info("x", { pin: 1, name: "Sam" });
    expect(other.records).toHaveLength(0);
    expect(fake.records[0]!.fields).toEqual({ pin: "[redacted]", name: "Sam" });
  });

  test("merge order: context, then bindings, then call fields; reserved names gain _", () => {
    const fake = fakeLogSink();
    const log = createLogger({
      sinks: [fake],
      now,
      context: () => ({ shared: "context", fromContext: 1, time_: "old" }),
    }).child({ shared: "binding", fromBinding: 2 });
    log.info("x", { shared: "call", level: "mine", time: "t", message: "m" });
    const { fields } = fake.records[0]!;
    expect(fields).toEqual({
      shared: "call",
      fromContext: 1,
      time_: "t",
      fromBinding: 2,
      level_: "mine",
      message_: "m",
    });
    expect(Object.keys(fields)).toEqual([
      "shared",
      "fromContext",
      "time_",
      "fromBinding",
      "level_",
      "message_",
    ]);
  });

  test("an Error counts as { error } and other non plain values as { value }", () => {
    const fake = fakeLogSink();
    const log = createLogger({ sinks: [fake], now });
    log.error("x", new Error("boom"));
    log.info("x", "text" as never);
    log.info("x", [1, 2] as never);
    log.info("x", null as never);
    expect((fake.records[0]!.fields.error as Record<string, unknown>).message).toBe("boom");
    expect(fake.records.slice(1).map((record) => record.fields)).toEqual([
      { value: "text" },
      { value: [1, 2] },
      { value: null },
    ]);
  });

  test("a message that is not a string is turned into one, or into [unreadable]", () => {
    const fake = fakeLogSink();
    const log = createLogger({ sinks: [fake], now });
    log.info(42 as never);
    log.info({
      toString() {
        throw new Error("no");
      },
    } as never);
    expect(fake.records.map((record) => record.message)).toEqual(["42", "[unreadable]"]);
  });
});

describe("levels (AC-2)", () => {
  test("a call below the threshold reads nothing and calls nothing", () => {
    const fake = fakeLogSink();
    let contextCalls = 0;
    let fieldReads = 0;
    const log = createLogger({ sinks: [fake], context: () => void contextCalls++ });
    log.debug("x", {
      get secretValue() {
        fieldReads++;
        return 1;
      },
    });
    expect([fake.records.length, contextCalls, fieldReads]).toEqual([0, 0, 0]);
  });

  test("silent writes nothing, and level and isEnabled report the threshold", () => {
    const fake = fakeLogSink();
    const log = createLogger({ sinks: [fake], level: "silent" });
    for (const level of LOG_LEVELS) log[level]("x");
    expect(fake.records).toHaveLength(0);
    expect(log.level).toBe("silent");
    expect(log.isEnabled("fatal")).toBe(false);

    const warn = createLogger({ sinks: [], level: "warn" });
    expect(LOG_LEVELS.map((level) => warn.isEnabled(level))).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
    expect(createLogger({ sinks: [] }).level).toBe("info");
  });

  test("a bad level throws the exact TypeError", () => {
    for (const level of ["INFO", "verbose", "", 3]) {
      expect(() => createLogger({ sinks: [], level: level as never })).toThrow(
        new TypeError("level must be one of trace, debug, info, warn, error, fatal, silent."),
      );
    }
  });

  test("LOG_LEVELS is frozen and isLogThreshold accepts the seven names only", () => {
    expect(LOG_LEVELS).toEqual(["trace", "debug", "info", "warn", "error", "fatal"]);
    expect(Object.isFrozen(LOG_LEVELS)).toBe(true);
    expect([...LOG_LEVELS, "silent"].every(isLogThreshold)).toBe(true);
    expect(["toString", "__proto__", "Info", 1, undefined].some(isLogThreshold)).toBe(false);
  });
});

describe("child loggers (AC-4)", () => {
  test("bindings merge parent first, are walked once, and share the sinks", async () => {
    const fake = fakeLogSink();
    let reads = 0;
    const parent = createLogger({ sinks: [fake], now, level: "debug" });
    const child = parent.child({ a: 1, b: 1 }).child({
      b: 2,
      get c() {
        reads++;
        return 3;
      },
    });
    child.debug("one");
    child.debug("two");
    expect(reads).toBe(1);
    expect(fake.records.map((record) => record.fields)).toEqual([
      { a: 1, b: 2, c: 3 },
      { a: 1, b: 2, c: 3 },
    ]);
    expect(child.level).toBe("debug");
    await child.close();
    expect(fake.closed).toBe(1);
    await parent.close();
    expect(fake.closed).toBe(1);
  });
});

describe("failures (AC-11)", () => {
  test("throwing and rejecting sinks are reported once each; the healthy sink gets every record", async () => {
    const errorSpy = spyOn(console, "error").mockImplementation(() => {});
    try {
      const fake = fakeLogSink();
      const throwing: LogSink = {
        write() {
          throw new Error("thrown");
        },
      };
      const rejecting: LogSink = { write: () => Promise.reject(new Error("rejected")) };
      const log = createLogger({ sinks: [throwing, rejecting, fake], now });
      log.info("one");
      log.info("two");
      await log.flush();
      expect(fake.records).toHaveLength(2);
      expect(errorSpy).toHaveBeenCalledTimes(2);
      expect(errorSpy.mock.calls.map((call) => call[0])).toEqual([
        "[ala-js/logging] A log sink failed. Later failures of this sink are not reported.",
        "[ala-js/logging] A log sink failed. Later failures of this sink are not reported.",
      ]);
    } finally {
      errorSpy.mockRestore();
    }
  });

  test("a throwing context function is reported once and the record is written without it", () => {
    const errorSpy = spyOn(console, "error").mockImplementation(() => {});
    try {
      const fake = fakeLogSink();
      const log = createLogger({
        sinks: [fake],
        now,
        context: () => {
          throw new Error("context");
        },
      });
      log.info("one", { a: 1 });
      log.info("two");
      expect(fake.records.map((record) => record.fields)).toEqual([{ a: 1 }, {}]);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy.mock.calls[0]![0]).toBe(
        "[ala-js/logging] The context function threw. Later failures are not reported.",
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  test("a sink that logs through the same logger does not recurse; later async logs work", async () => {
    const errorSpy = spyOn(console, "error").mockImplementation(() => {});
    try {
      const fake = fakeLogSink();
      let log: ReturnType<typeof createLogger> | undefined;
      let later: Promise<void> | undefined;
      const chatty: LogSink = {
        write(record) {
          if (record.message !== "outer") return;
          log!.warn("inner");
          later = Promise.resolve().then(() => log!.info("later"));
        },
      };
      log = createLogger({ sinks: [chatty, fake], now });
      log.info("outer");
      await later;
      expect(fake.records.map((record) => record.message)).toEqual(["outer", "later"]);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(String(errorSpy.mock.calls[0]![0])).toStartWith(
        "[ala-js/logging] A log call was made from inside a sink",
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  test("a console.error that throws, and a thenable whose then getter throws, never reach the caller", async () => {
    const errorSpy = spyOn(console, "error").mockImplementation(() => {
      throw new Error("console is broken");
    });
    try {
      const hostile = {
        // oxlint-disable-next-line unicorn/no-thenable -- a hostile thenable is the point.
        get then() {
          throw new Error("then");
        },
      };
      const log = createLogger({
        sinks: [{ write: () => hostile as never }, { write: () => Promise.reject(new Error("x")) }],
      });
      expect(() => log.info("x")).not.toThrow();
      await expect(log.flush()).resolves.toBeUndefined();
      await log.close();
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describe("flush and close (AC-12)", () => {
  test("flush waits for pending writes, then each sink's flush", async () => {
    const events: string[] = [];
    const { promise, resolve } = Promise.withResolvers<void>();
    const slow: LogSink = {
      write: () => promise.then(() => void events.push("write settled")),
      flush: () => void events.push("flush"),
    };
    const log = createLogger({ sinks: [slow] });
    log.info("x");
    const flushed = log.flush().then(() => events.push("flushed"));
    await Promise.resolve();
    expect(events).toEqual([]);
    resolve();
    await flushed;
    expect(events).toEqual(["write settled", "flush", "flushed"]);
  });

  test("close flushes, closes each sink once in order, and returns the same promise", async () => {
    const order: string[] = [];
    const sink = (name: string): LogSink => ({
      write: () => {},
      flush: () => void order.push(`flush ${name}`),
      close: async () => {
        await Promise.resolve();
        order.push(`close ${name}`);
      },
    });
    const log = createLogger({ sinks: [sink("a"), sink("b")] });
    const first = log.close();
    expect(log.close()).toBe(first);
    await first;
    expect(order).toEqual(["flush a", "flush b", "close a", "close b"]);
  });

  test("a call after close still reaches the sinks", async () => {
    const fake = fakeLogSink();
    const log = createLogger({ sinks: [fake] });
    await log.close();
    log.info("after");
    expect(fake.records).toHaveLength(1);
  });
});

// AC-16: a fresh process, so nothing a test file imported is already loaded.
describe("no cost when unused (AC-16)", () => {
  const src = new URL("..", import.meta.url).pathname;
  const run = async (code: string) => {
    const child = Bun.spawn({
      cmd: [process.execPath, "-e", code],
      cwd: src,
      env: { ...process.env, NO_COLOR: "1" },
      stdout: "pipe",
      stderr: "pipe",
      timeout: 10_000,
    });
    const [stdout, stderr, code_] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    return { stdout, stderr, code: code_ };
  };

  test("importing ala-js, ala-js/http, and ala-js/container loads no file from src/logging", async () => {
    const result = await run(
      'await import("./index.ts"); await import("./http/index.ts"); await import("./container/index.ts");' +
        "const loaded = Object.keys(require.cache);" +
        'console.log(loaded.some((path) => path.includes("/http/")), loaded.filter((path) => path.includes("/logging/")).length);',
    );
    expect(result).toEqual({ stdout: "true 0\n", stderr: "", code: 0 });
  });

  test("importing ala-js/logging writes nothing", async () => {
    const result = await run('await import("./logging/index.ts");');
    expect(result).toEqual({ stdout: "", stderr: "", code: 0 });
  });
});

// Gaps found by /test.
describe("the default sink (AC-1)", () => {
  test("with no sinks option, a call writes one JSON line to stdout when piped", async () => {
    const child = Bun.spawn({
      cmd: [
        process.execPath,
        "-e",
        'const { createLogger } = await import("./logging/index.ts"); createLogger({ now: () => 0 }).info("hi", { a: 1 });',
      ],
      cwd: new URL("..", import.meta.url).pathname,
      env: { ...process.env, FORCE_COLOR: "", NO_COLOR: "1" },
      stdout: "pipe",
      stderr: "pipe",
      timeout: 10_000,
    });
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    expect({ stdout, stderr, code }).toEqual({
      stdout: '{"time":"1970-01-01T00:00:00.000Z","level":"info","message":"hi","a":1}\n',
      stderr: "",
      code: 0,
    });
  });
});

describe("child flush (AC-4)", () => {
  test("flush on a child flushes the shared sinks", async () => {
    const fake = fakeLogSink();
    await createLogger({ sinks: [fake] })
      .child({ a: 1 })
      .child({ b: 2 })
      .flush();
    expect(fake.flushed).toBe(1);
  });

  test("a child given an Error or a non plain value binds it like a call would", () => {
    const fake = fakeLogSink();
    const log = createLogger({ sinks: [fake], now });
    log.child(new Error("bound") as never).info("x");
    log.child("text" as never).info("y");
    expect((fake.records[0]!.fields.error as Record<string, unknown>).message).toBe("bound");
    expect(fake.records[1]!.fields).toEqual({ value: "text" });
  });
});

describe("more failures (AC-11)", () => {
  test("a failing flush shares the sink's report once flag with a failing write", async () => {
    const errorSpy = spyOn(console, "error").mockImplementation(() => {});
    try {
      const sink: LogSink = {
        write() {
          throw new Error("write");
        },
        flush: () => Promise.reject(new Error("flush")),
        close() {
          throw new Error("close");
        },
      };
      const log = createLogger({ sinks: [sink] });
      log.info("x");
      await log.flush();
      await log.close();
      expect(errorSpy).toHaveBeenCalledTimes(1);
    } finally {
      errorSpy.mockRestore();
    }
  });

  test("a flush failure alone is reported once, with the sink text", async () => {
    const errorSpy = spyOn(console, "error").mockImplementation(() => {});
    try {
      const log = createLogger({
        sinks: [{ write: () => {}, flush: () => Promise.reject(new Error("flush")) }],
      });
      await log.flush();
      await log.flush();
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy.mock.calls[0]![0]).toBe(
        "[ala-js/logging] A log sink failed. Later failures of this sink are not reported.",
      );
      expect((errorSpy.mock.calls[0]![1] as Error).message).toBe("flush");
    } finally {
      errorSpy.mockRestore();
    }
  });

  test("a context function that logs is dropped and reported once, and the outer record is written", () => {
    const errorSpy = spyOn(console, "error").mockImplementation(() => {});
    try {
      const fake = fakeLogSink();
      let log: ReturnType<typeof createLogger> | undefined;
      log = createLogger({
        sinks: [fake],
        now,
        context: () => {
          log!.info("from context");
          return { ctx: true };
        },
      });
      log.info("one");
      log.info("two");
      expect(fake.records.map((record) => [record.message, record.fields.ctx])).toEqual([
        ["one", true],
        ["two", true],
      ]);
      expect(errorSpy).toHaveBeenCalledTimes(1);
    } finally {
      errorSpy.mockRestore();
    }
  });

  test("a clock that throws falls back to Date.now and the call still writes", () => {
    const fake = fakeLogSink();
    const before = Date.now();
    createLogger({
      sinks: [fake],
      now: () => {
        throw new Error("clock");
      },
    }).info("x");
    expect(fake.records[0]!.time).toBeGreaterThanOrEqual(before);
  });
});

describe("flush timing (AC-12)", () => {
  test("a write started while flush waits is left for the next flush", async () => {
    const first = Promise.withResolvers<void>();
    const second = Promise.withResolvers<void>();
    const gates = [first.promise, second.promise];
    const log = createLogger({ sinks: [{ write: () => gates.shift() }] });
    log.info("one");
    let flushed = false;
    const flushing = log.flush().then(() => (flushed = true));
    log.info("two");
    first.resolve();
    await flushing;
    expect(flushed).toBe(true);
    let secondFlushed = false;
    const next = log.flush().then(() => (secondFlushed = true));
    await Promise.resolve();
    await Promise.resolve();
    expect(secondFlushed).toBe(false);
    second.resolve();
    await next;
    expect(secondFlushed).toBe(true);
  });

  test("close waits for each sink's close before the next one starts", async () => {
    const order: string[] = [];
    const gate = Promise.withResolvers<void>();
    const log = createLogger({
      sinks: [
        {
          write: () => {},
          close: () => gate.promise.then(() => void order.push("a closed")),
        },
        { write: () => {}, close: () => void order.push("b closed") },
      ],
    });
    const closing = log.close();
    await Promise.resolve();
    await Promise.resolve();
    expect(order).toEqual([]);
    gate.resolve();
    await closing;
    expect(order).toEqual(["a closed", "b closed"]);
  });
});

// Review finding (2026-12-06): a clock that returns garbage must not lose records.
describe("a clock that returns a bad time (AC-3, AC-11)", () => {
  test.each([Number.NaN, Number.POSITIVE_INFINITY, 9e15, "soon"])(
    "now returning %p falls back to Date.now and the JSON sink still writes",
    (bad) => {
      const errorSpy = spyOn(console, "error").mockImplementation(() => {});
      try {
        const lines: string[] = [];
        const before = Date.now();
        createLogger({
          now: () => bad as number,
          sinks: [consoleSink({ format: "json", write: (line) => void lines.push(line) })],
        }).info("x");
        expect(lines).toHaveLength(1);
        expect(Date.parse((JSON.parse(lines[0]!) as { time: string }).time)).toBeGreaterThanOrEqual(
          before - 1,
        );
        expect(errorSpy).not.toHaveBeenCalled();
      } finally {
        errorSpy.mockRestore();
      }
    },
  );

  test("the edges of the Date range are kept", () => {
    const fake = fakeLogSink();
    const log = createLogger({ sinks: [fake], now: () => -8.64e15 });
    log.info("x");
    expect(fake.records[0]!.time).toBe(-8.64e15);
  });
});
