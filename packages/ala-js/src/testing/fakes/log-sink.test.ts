// The memory log sink (spec 0007, AC-13).

import { describe, expect, test } from "bun:test";
import { createLogger } from "../../logging/index.ts";
import { fakeLogSink } from "../index.ts";

describe("fakeLogSink", () => {
  test("records what the logger writes, in order, and counts flush and close", async () => {
    const sink = fakeLogSink();
    const log = createLogger({ sinks: [sink], now: () => 5 });
    log.info("one");
    log.warn("two", { a: 1 });
    await log.close();
    expect(sink.records.map((record) => [record.level, record.message])).toEqual([
      ["info", "one"],
      ["warn", "two"],
    ]);
    expect(sink.records[1]).toEqual({ time: 5, level: "warn", message: "two", fields: { a: 1 } });
    expect([sink.flushed, sink.closed]).toEqual([1, 1]);
  });

  test("clear empties the records and keeps the counters", () => {
    const sink = fakeLogSink();
    const log = createLogger({ sinks: [sink] });
    log.info("x");
    sink.flush();
    sink.clear();
    expect(sink.records).toHaveLength(0);
    expect(sink.flushed).toBe(1);
    log.info("y");
    expect(sink.records.map((record) => record.message)).toEqual(["y"]);
  });

  test("each fake is independent and frozen", () => {
    const a = fakeLogSink();
    const b = fakeLogSink();
    createLogger({ sinks: [a] }).info("only a");
    a.close();
    expect(b.records).toHaveLength(0);
    expect(b.closed).toBe(0);
    expect(Object.isFrozen(a)).toBe(true);
  });
});
