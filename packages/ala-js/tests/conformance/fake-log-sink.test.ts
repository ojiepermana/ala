// Runs the log sink conformance suite against the memory fake (spec 0007, AC-13).

import { fakeLogSink, logSinkConformance } from "../../src/testing/index.ts";

logSinkConformance("fakeLogSink", () => {
  const sink = fakeLogSink();
  return { sink, written: () => sink.records.length };
});
