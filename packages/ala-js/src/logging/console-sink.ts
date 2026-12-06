// The console sink (spec 0007, AC-9 and AC-10): JSON lines for machines, short
// readable lines for a terminal. Every level goes to stdout, one write per
// record, with no buffer, so there is nothing to flush or close.

import type { JsonValue, LogLevel, LogRecord, LogSink } from "./contracts.ts";

/** The options of `consoleSink`. */
export interface ConsoleSinkOptions {
  /** Default: `pretty` when `isTTY` is true, else `json`. */
  readonly format?: "json" | "pretty" | undefined;
  /** ANSI colors in the pretty format. Default: `Bun.enableANSIColors`, read when the sink is created. */
  readonly color?: boolean | undefined;
  /** Whether the output is a terminal. Default: `process.stdout.isTTY === true`. */
  readonly isTTY?: boolean | undefined;
  /** Receives each finished line, with its trailing newline. Default: `process.stdout.write`. */
  readonly write?: ((line: string) => void) | undefined;
}

const RESET = "\u001b[0m";
const DIM = "\u001b[2m";
const LEVEL_COLOR: Readonly<Record<LogLevel, string>> = {
  trace: "\u001b[90m",
  debug: "\u001b[90m",
  info: "\u001b[32m",
  warn: "\u001b[33m",
  error: "\u001b[31m",
  fatal: "\u001b[31m",
};

/**
 * One JSON line: `time` as ISO 8601 UTC, then `level`, `message`, and the fields. The line is
 * built by hand, because one object would put a field key such as `"404"` before `time`
 * (JavaScript lists integer keys first). Among the fields, integer keys still come first.
 */
function jsonLine(record: LogRecord): string {
  const head = JSON.stringify({
    time: new Date(record.time).toISOString(),
    level: record.level,
    message: record.message,
  });
  const fields = JSON.stringify(record.fields);
  if (fields === "{}") return `${head}\n`;
  return `${head.slice(0, -1)},${fields.slice(1)}\n`;
}

// C0 controls, DEL, and C1 controls: anything a terminal may act on.
// oxlint-disable-next-line no-control-regex -- matching control characters is the point.
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;

/** Writes every control character as its JSON escape, so text stays on one line and inert. */
function escapeControl(text: string): string {
  return text.replaceAll(CONTROL, (char) => {
    const code = char.charCodeAt(0);
    return code < 0x20
      ? JSON.stringify(char).slice(1, -1)
      : `\\u${code.toString(16).padStart(4, "0")}`;
  });
}

const BARE = /^[A-Za-z0-9_.:/@-]+$/;

/** A value in `key=value`: bare when it is a simple word, else JSON (escaped, one line). */
function valueText(value: JsonValue): string {
  return typeof value === "string" && BARE.test(value)
    ? value
    : escapeControl(JSON.stringify(value));
}

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

function clock(time: number): string {
  const date = new Date(time);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

type ErrorLike = { readonly stack: string; readonly [key: string]: JsonValue };

function isErrorLike(value: JsonValue): value is ErrorLike {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as Record<string, JsonValue>).stack === "string"
  );
}

/** The stack lines of an error object and its causes, each indented by two spaces. */
function stackBlock(error: ErrorLike): string[] {
  const lines = error.stack.split("\n").map((line) => `  ${escapeControl(line)}`);
  const { cause } = error;
  if (cause === undefined) return lines;
  if (isErrorLike(cause)) return [...lines, "  caused by:", ...stackBlock(cause)];
  return [...lines, `  caused by: ${escapeControl(JSON.stringify(cause))}`];
}

const SKIPPED_ERROR_KEYS = new Set(["name", "message", "stack", "cause"]);

/** `HH:MM:SS.mmm LEVEL message key=value ...`, then any stack blocks. */
function prettyLine(record: LogRecord, color: boolean): string {
  const time = clock(record.time);
  const level = record.level.toUpperCase().padEnd(5);
  const parts = [
    color ? `${DIM}${time}${RESET}` : time,
    color ? `${LEVEL_COLOR[record.level]}${level}${RESET}` : level,
    escapeControl(record.message),
  ];
  const pair = (key: string, text: string) => {
    const name = escapeControl(key);
    parts.push(color ? `${DIM}${name}=${RESET}${text}` : `${name}=${text}`);
  };
  const blocks: string[] = [];
  for (const [key, value] of Object.entries(record.fields)) {
    if (!isErrorLike(value)) {
      pair(key, valueText(value));
      continue;
    }
    for (const [name, inner] of Object.entries(value)) {
      if (SKIPPED_ERROR_KEYS.has(name)) continue;
      if (name === "errors" && Array.isArray(inner)) pair(`${key}.errors`, String(inner.length));
      else pair(`${key}.${name}`, valueText(inner));
    }
    blocks.push(...stackBlock(value));
  }
  return [parts.join(" "), ...blocks].join("\n") + "\n";
}

/** A sink that writes each record as one line to stdout, or to the `write` option. */
export function consoleSink(options: ConsoleSinkOptions = {}): LogSink {
  const isTTY = options.isTTY ?? process.stdout.isTTY === true;
  const format = options.format ?? (isTTY ? "pretty" : "json");
  if (format !== "json" && format !== "pretty") {
    throw new TypeError("format must be json or pretty.");
  }
  const color = options.color ?? Bun.enableANSIColors;
  const output =
    options.write ??
    ((line: string) => {
      process.stdout.write(line);
    });
  const toLine = format === "json" ? jsonLine : (record: LogRecord) => prettyLine(record, color);
  return Object.freeze({
    write(record: LogRecord): void {
      output(toLine(record));
    },
  });
}
