// Runs the log sink conformance suite against the console sink, in both formats,
// with a collecting `write` (spec 0007, AC-13).

import { consoleSink } from "../../src/logging/index.ts";
import { logSinkConformance } from "../../src/testing/index.ts";

for (const format of ["json", "pretty"] as const) {
  logSinkConformance(`consoleSink (${format})`, () => {
    const lines: string[] = [];
    const sink = consoleSink({ format, color: false, write: (line) => void lines.push(line) });
    return { sink, written: () => lines.length };
  });
}
