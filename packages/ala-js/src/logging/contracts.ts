// The logging contracts (spec 0007, "Public surface"). A record is the one value
// that crosses the sink contract: frozen, plain JSON data, already redacted.

/** The six levels, lowest first. */
export type LogLevel = "trace" | "debug" | "info" | "warn" | "error" | "fatal";

/** A logger's threshold: a level, or `silent`, which writes nothing. */
export type LogThreshold = LogLevel | "silent";

/** Plain JSON data, the only thing a sink ever receives in `fields`. */
export type JsonValue =
  string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/** The fields of a log call or of a child logger's bindings. Any value is accepted and made safe. */
export type LogFields = Readonly<Record<string, unknown>>;

/** One log line, built once per call and shared by every sink. Deep frozen. */
export interface LogRecord {
  /** Milliseconds since the epoch. */
  readonly time: number;
  readonly level: LogLevel;
  readonly message: string;
  /** Never holds the keys `time`, `level`, or `message`; those are stored as `time_`, `level_`, `message_`. */
  readonly fields: Readonly<Record<string, JsonValue>>;
}

/** Where records are written, such as the console. A failing sink never reaches the caller. */
export interface LogSink {
  write(record: LogRecord): void | Promise<void>;
  flush?(): void | Promise<void>;
  close?(): void | Promise<void>;
}

/** A logger. Every method is safe to call at any time: none throws or rejects. */
export interface Logger {
  /** The threshold. */
  readonly level: LogThreshold;
  trace(message: string, fields?: LogFields | Error): void;
  debug(message: string, fields?: LogFields | Error): void;
  info(message: string, fields?: LogFields | Error): void;
  warn(message: string, fields?: LogFields | Error): void;
  error(message: string, fields?: LogFields | Error): void;
  fatal(message: string, fields?: LogFields | Error): void;
  /** Whether a call at `level` would write. */
  isEnabled(level: LogLevel): boolean;
  /** A logger that adds `fields` to every record and shares everything else with this one. */
  child(fields: LogFields): Logger;
  /** Resolves when pending writes and every sink's `flush` have settled. */
  flush(): Promise<void>;
  /** Flushes, then closes each sink once, in order. Returns the same promise when called again. */
  close(): Promise<void>;
}

/** The options of `createLogger`. */
export interface LoggerOptions {
  /** The threshold. Default `info`. */
  readonly level?: LogThreshold | undefined;
  /** Default `[consoleSink()]`. An empty list writes nothing. */
  readonly sinks?: readonly LogSink[] | undefined;
  /** Fields added to every record, such as `scopeMetadata` from `ala-js/container`. */
  readonly context?: (() => LogFields | undefined) | undefined;
  /** Keys whose values are hidden. Default `DEFAULT_REDACT_KEYS`. An empty list turns redaction off. */
  readonly redact?: readonly string[] | undefined;
  /** The clock, in milliseconds since the epoch. Default `Date.now`. */
  readonly now?: (() => number) | undefined;
}
