// The log sink conformance suite (spec 0007, AC-13, rules S1 to S5). It is
// written against the contract alone: the logging folder is reached through
// `import type` only.

import { describe, expect, test } from "bun:test";
import type { JsonValue, LogLevel, LogRecord, LogSink } from "../../logging/index.ts";

/** What `create` returns: the sink, and how many records its target has received. */
export interface LogSinkUnderTest {
  readonly sink: LogSink;
  readonly written: () => number | Promise<number>;
}

const LEVELS: readonly LogLevel[] = ["trace", "debug", "info", "warn", "error", "fatal"];

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    for (const inner of Object.values(value)) deepFreeze(inner);
    Object.freeze(value);
  }
  return value;
}

/** A deep frozen record, built the way the logger builds one: no prototypes inside fields. */
function record(level: LogLevel, index = 0): LogRecord {
  const fields = Object.assign(Object.create(null) as Record<string, JsonValue>, {
    index,
    nested: { list: [1, "two", null, { deep: true }] },
    empty: null,
    error: {
      name: "Error",
      message: "boom",
      stack: "Error: boom\n    at test (suite.ts:1:1)",
      cause: { name: "TypeError", message: "inner", stack: "TypeError: inner" },
    },
  });
  return deepFreeze({ time: 1_700_000_000_000, level, message: `record ${index}`, fields });
}

async function settle(value: unknown): Promise<void> {
  await value;
}

async function flushed(sink: LogSink): Promise<void> {
  if (sink.flush !== undefined) await settle(sink.flush());
}

async function closeAtEnd(sink: LogSink): Promise<void> {
  if (sink.close !== undefined) await settle(sink.close());
}

/** One named rule. It rejects when the sink breaks the contract. */
export interface SinkCheck {
  readonly name: string;
  readonly run: (create: () => LogSinkUnderTest | Promise<LogSinkUnderTest>) => Promise<void>;
}

/** The rules, in table order. Internal: `ala-js/testing` exports only the suite. */
export const LOG_SINK_CHECKS: readonly SinkCheck[] = [
  {
    name: "S1 and S4: accepts a deep frozen record of every level without throwing",
    async run(create) {
      const { sink } = await create();
      try {
        for (const level of LEVELS) await settle(sink.write(record(level)));
      } finally {
        await closeAtEnd(sink);
      }
    },
  },
  {
    name: "S2: after flush, written() equals the number of write calls",
    async run(create) {
      const { sink, written } = await create();
      try {
        for (const level of LEVELS) await settle(sink.write(record(level)));
        await flushed(sink);
        expect(await written()).toBe(LEVELS.length);
      } finally {
        await closeAtEnd(sink);
      }
    },
  },
  {
    name: "S3: 100 writes made without awaiting, then flush, report 100",
    async run(create) {
      const { sink, written } = await create();
      try {
        const results: unknown[] = [];
        for (let index = 0; index < 100; index++) results.push(sink.write(record("info", index)));
        // The count must be right after flush alone: flush is what makes buffered writes
        // visible. The write results are awaited only afterwards, so none is left floating.
        await flushed(sink);
        expect(await written()).toBe(100);
        await Promise.all(results);
      } finally {
        await closeAtEnd(sink);
      }
    },
  },
  {
    name: "S5: close may be called twice",
    async run(create) {
      const { sink } = await create();
      await settle(sink.write(record("info")));
      if (sink.close === undefined) return;
      await settle(sink.close());
      await settle(sink.close());
    },
  },
];

/**
 * Registers the log sink conformance tests for one sink under `describe(label)`.
 * Call it from a test file only: it imports `bun:test`.
 */
export function logSinkConformance(
  label: string,
  create: () => LogSinkUnderTest | Promise<LogSinkUnderTest>,
): void {
  describe(label, () => {
    for (const check of LOG_SINK_CHECKS) test(check.name, () => check.run(create));
  });
}
