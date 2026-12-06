// The public surface of `ala-js/logging` (spec 0007).

export type {
  JsonValue,
  LogFields,
  LogLevel,
  LogRecord,
  LogSink,
  LogThreshold,
  Logger,
  LoggerOptions,
} from "./contracts.ts";
export { LOG_LEVELS, isLogThreshold } from "./levels.ts";
export { DEFAULT_REDACT_KEYS } from "./serialize.ts";
export { createLogger } from "./logger.ts";
export { consoleSink, type ConsoleSinkOptions } from "./console-sink.ts";
