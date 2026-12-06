// The console sink's two formats (spec 0007, AC-9 and AC-10).
process.env.TZ = "UTC";

import { describe, expect, test } from "bun:test";
import { consoleSink, createLogger, type ConsoleSinkOptions, type LogLevel } from "./index.ts";

const TIME = Date.UTC(2026, 11, 6, 9, 5, 7, 42);

/** Every line one call writes through a console sink with these options. */
function linesOf(
  options: ConsoleSinkOptions,
  message: string,
  fields?: Record<string, unknown> | Error,
  level: LogLevel = "info",
) {
  const lines: string[] = [];
  const log = createLogger({
    level: "trace",
    now: () => TIME,
    sinks: [consoleSink({ ...options, write: (line) => void lines.push(line) })],
  });
  log[level](message, fields);
  return lines;
}

describe("JSON format (AC-9)", () => {
  test("one line: time, level, message, then the fields in order", () => {
    expect(
      linesOf({ format: "json" }, "Employee created.", { employeeId: 1, module: "employee" }),
    ).toEqual([
      '{"time":"2026-12-06T09:05:07.042Z","level":"info","message":"Employee created.","employeeId":1,"module":"employee"}\n',
    ]);
  });

  test("a newline in the message or a value stays on one line", () => {
    const [line] = linesOf({ format: "json" }, "two\nlines", { note: "a\nb" });
    expect(line!.split("\n")).toEqual([expect.any(String), ""]);
    expect(JSON.parse(line!)).toMatchObject({ message: "two\nlines", note: "a\nb" });
  });
});

describe("pretty format (AC-10)", () => {
  const pretty = { format: "pretty", color: false } as const;

  test("time, padded level, message, and key=value pairs, bare or JSON", () => {
    expect(
      linesOf(pretty, "Employee created.", {
        employeeId: 1,
        path: "/employees/1",
        name: "Sam Lee",
        empty: "",
        flag: true,
        list: [1, 2],
      }),
    ).toEqual([
      '09:05:07.042 INFO  Employee created. employeeId=1 path=/employees/1 name="Sam Lee" empty="" flag=true list=[1,2]\n',
    ]);
  });

  test("a line with no fields ends right after the message", () => {
    expect(linesOf(pretty, "Ready.", undefined, "warn")).toEqual(["09:05:07.042 WARN  Ready.\n"]);
  });

  test("an error field prints its stack below, with each cause, and its extra keys on the line", () => {
    const inner = new TypeError("inner");
    inner.stack = "TypeError: inner\n    at b (b.ts:2:2)";
    const outer = Object.assign(new Error("outer", { cause: inner }), { code: "E_BUSY" });
    outer.stack = "Error: outer\n    at a (a.ts:1:1)";
    expect(linesOf(pretty, "Request failed.", { error: outer }, "error")).toEqual([
      "09:05:07.042 ERROR Request failed. error.code=E_BUSY\n" +
        "  Error: outer\n" +
        "      at a (a.ts:1:1)\n" +
        "  caused by:\n" +
        "  TypeError: inner\n" +
        "      at b (b.ts:2:2)\n",
    ]);
  });

  test("a cause without a stack is printed as JSON, and errors as a count", () => {
    const error = new AggregateError([new Error("a")], "many", { cause: "why" });
    error.stack = "AggregateError: many";
    expect(linesOf(pretty, "x", { error })).toEqual([
      '09:05:07.042 INFO  x error.errors=1\n  AggregateError: many\n  caused by: "why"\n',
    ]);
  });

  test("control characters in the message, keys, and stack lines are escaped", () => {
    const error = new Error("x");
    error.stack = "Error: x\u001b[31m\r";
    expect(linesOf(pretty, "a\u001b[2Jb\nc", { "k\ney": "v", error })).toEqual([
      "09:05:07.042 INFO  a\\u001b[2Jb\\nc k\\ney=v\n  Error: x\\u001b[31m\\r\n",
    ]);
  });

  test("colors wrap the time, the level, and each key", () => {
    expect(linesOf({ format: "pretty", color: true }, "x", { a: 1 }, "error")).toEqual([
      "\u001b[2m09:05:07.042\u001b[0m \u001b[31mERROR\u001b[0m x \u001b[2ma=\u001b[0m1\n",
    ]);
  });
});

describe("defaults (AC-10)", () => {
  test("isTTY chooses pretty, otherwise JSON", () => {
    expect(linesOf({ isTTY: true, color: false }, "x")).toEqual(["09:05:07.042 INFO  x\n"]);
    expect(linesOf({ isTTY: false }, "x")[0]).toStartWith('{"time":');
  });

  test("an unknown format throws when the sink is created", () => {
    expect(() => consoleSink({ format: "xml" as never })).toThrow(
      new TypeError("format must be json or pretty."),
    );
  });

  test("the console sink has no flush or close", () => {
    const sink = consoleSink({ write: () => {} });
    expect(sink.flush).toBeUndefined();
    expect(sink.close).toBeUndefined();
  });
});

// Gaps found by /test.
describe("pretty format edges (AC-10)", () => {
  const pretty = { format: "pretty", color: false } as const;

  test("only a top level error gets a stack block; a nested one is plain JSON", () => {
    const error = new Error("inner");
    error.stack = "Error: inner";
    expect(linesOf(pretty, "x", { wrapper: { error } })).toEqual([
      '09:05:07.042 INFO  x wrapper={"error":{"name":"Error","message":"inner","stack":"Error: inner"}}\n',
    ]);
  });

  test("an Error as the second argument prints its stack under the error key", () => {
    const error = new TypeError("bad");
    error.stack = "TypeError: bad\n    at x (x.ts:1:1)";
    expect(linesOf(pretty, "Failed.", error, "fatal")).toEqual([
      "09:05:07.042 FATAL Failed.\n  TypeError: bad\n      at x (x.ts:1:1)\n",
    ]);
  });

  test("DEL and C1 control characters are escaped too", () => {
    expect(linesOf(pretty, "a\u007fb\u009bc")).toEqual(["09:05:07.042 INFO  a\\u007fb\\u009bc\n"]);
  });

  test("a redacted value is written as JSON, since brackets are not in the bare set", () => {
    expect(linesOf(pretty, "x", { password: "hunter2" })).toEqual([
      '09:05:07.042 INFO  x password="[redacted]"\n',
    ]);
  });
});

describe("JSON format edges (AC-9)", () => {
  test("a __proto__ field is written as data, and a redacted key never leaks", () => {
    const fields = JSON.parse('{"__proto__":{"x":1},"token":"t-123"}') as Record<string, unknown>;
    const [line] = linesOf({ format: "json" }, "m", fields);
    expect(line).toBe(
      '{"time":"2026-12-06T09:05:07.042Z","level":"info","message":"m","__proto__":{"x":1},"token":"[redacted]"}\n',
    );
  });
});

// Review finding (2026-12-06): an integer like key must not jump ahead of time.
describe("JSON key order with integer keys (AC-9)", () => {
  test("time, level, and message always lead; integer keys come first among the fields", () => {
    const [line] = linesOf({ format: "json" }, "m", { b: 2, "404": "x", a: 1 });
    expect(line).toBe(
      '{"time":"2026-12-06T09:05:07.042Z","level":"info","message":"m","404":"x","b":2,"a":1}\n',
    );
  });
});
