// The memory log sink (spec 0007, AC-13): a test passes it to createLogger and
// asserts on records instead of reading stdout. Each fake is independent.

import type { LogRecord, LogSink } from "../../logging/index.ts";

/** A memory sink, with what it received. */
export interface FakeLogSink extends LogSink {
  /** Every record written since it was made or last cleared, in order. */
  readonly records: readonly LogRecord[];
  /** How many times `flush` was called. */
  readonly flushed: number;
  /** How many times `close` was called. */
  readonly closed: number;
  /** Empties `records`. The counters stay. */
  clear(): void;
  flush(): void;
  close(): void;
}

/** A new memory sink with no records. */
export function fakeLogSink(): FakeLogSink {
  const records: LogRecord[] = [];
  let flushed = 0;
  let closed = 0;
  return Object.freeze({
    get records(): readonly LogRecord[] {
      return records;
    },
    get flushed() {
      return flushed;
    },
    get closed() {
      return closed;
    },
    write(record: LogRecord) {
      records.push(record);
    },
    flush() {
      flushed++;
    },
    close() {
      closed++;
    },
    clear() {
      records.length = 0;
    },
  });
}
