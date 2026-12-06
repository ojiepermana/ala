// createLogger (spec 0007, "How one log call works"). One call builds one frozen
// record and hands it to every sink in order. Nothing here throws into the
// caller: failed sinks and a failed context function are reported once each
// on console.error and then stay quiet.

import { consoleSink } from "./console-sink.ts";
import type {
  JsonValue,
  LogFields,
  LogLevel,
  LogRecord,
  LogSink,
  LogThreshold,
  Logger,
  LoggerOptions,
} from "./contracts.ts";
import { isLogThreshold, rankOf } from "./levels.ts";
import {
  DEFAULT_REDACT_LIST,
  fieldsOf,
  isPlainObject,
  normalizeRedactList,
  serializeFields,
} from "./serialize.ts";

const SINK_FAILED =
  "[ala-js/logging] A log sink failed. Later failures of this sink are not reported.";
const CONTEXT_FAILED =
  "[ala-js/logging] The context function threw. Later failures are not reported.";
const NESTED_CALL =
  "[ala-js/logging] A log call was made from inside a sink or the context function and was dropped. Later ones are not reported.";
const LEVEL_ERROR = "level must be one of trace, debug, info, warn, error, fatal, silent.";
const RESERVED = new Set(["time", "level", "message"]);

type JsonObject = Readonly<Record<string, JsonValue>>;

/** Everything a root logger and its children share. */
interface Root {
  readonly level: LogThreshold;
  readonly threshold: number;
  readonly sinks: readonly LogSink[];
  readonly context: (() => LogFields | undefined) | undefined;
  readonly redact: readonly string[];
  readonly now: () => number;
  readonly pending: Set<Promise<void>>;
  readonly reported: Set<LogSink>;
  contextReported: boolean;
  nestedReported: boolean;
  /** Set while a log call runs, so a sink or context function that logs cannot recurse. */
  inside: boolean;
  closing: Promise<void> | undefined;
}

const EMPTY: JsonObject = Object.freeze(Object.create(null) as Record<string, JsonValue>);

/** console.error that can never throw into the logger. */
function report(...parts: unknown[]): void {
  try {
    console.error(...parts);
  } catch {
    // Nothing is left to report to.
  }
}

function reportSink(root: Root, sink: LogSink, error: unknown): void {
  if (root.reported.has(sink)) return;
  root.reported.add(sink);
  report(SINK_FAILED, error);
}

/** Tracks a value returned by a sink method when it is a thenable. Never throws. */
function track(root: Root, sink: LogSink, result: unknown): Promise<void> | undefined {
  let then: unknown;
  try {
    if ((typeof result !== "object" && typeof result !== "function") || result === null) {
      return undefined;
    }
    then = (result as { then?: unknown }).then;
    if (typeof then !== "function") return undefined;
    const settled = new Promise<void>((resolve, reject) => {
      (then as (onFulfilled: () => void, onRejected: (error: unknown) => void) => unknown).call(
        result,
        () => resolve(),
        reject,
      );
    }).then(undefined, (error: unknown) => reportSink(root, sink, error));
    return settled;
  } catch (error) {
    reportSink(root, sink, error);
    return undefined;
  }
}

/** Calls `sink[method]()` when it exists and waits for it. Never rejects. */
async function callOptional(root: Root, sink: LogSink, method: "flush" | "close") {
  let result: unknown;
  try {
    const fn = sink[method];
    if (typeof fn !== "function") return;
    result = fn.call(sink);
  } catch (error) {
    reportSink(root, sink, error);
    return;
  }
  await track(root, sink, result);
}

function write(root: Root, record: LogRecord): void {
  for (const sink of root.sinks) {
    let result: unknown;
    try {
      result = sink.write(record);
    } catch (error) {
      reportSink(root, sink, error);
      continue;
    }
    const settled = track(root, sink, result);
    if (settled === undefined) continue;
    root.pending.add(settled);
    void settled.then(() => root.pending.delete(settled));
  }
}

/** Calls the context function and walks its result. A throw is reported once. */
function contextFields(root: Root): JsonObject {
  if (root.context === undefined) return EMPTY;
  try {
    const result: unknown = root.context();
    return isPlainObject(result) ? serializeFields(result, root.redact) : EMPTY;
  } catch (error) {
    if (!root.contextReported) {
      root.contextReported = true;
      report(CONTEXT_FAILED, error);
    }
    return EMPTY;
  }
}

/** Turns a call's second argument or a child's bindings into walked fields. */
function walkArgument(argument: unknown, redact: readonly string[]): JsonObject {
  try {
    const fields = fieldsOf(argument);
    return fields === undefined ? EMPTY : serializeFields(fields, redact);
  } catch {
    return serializeFields({ value: "[unreadable]" }, redact);
  }
}

/** Context, then bindings, then call fields; later keys win; reserved names gain `_`. */
function merge(...parts: JsonObject[]): JsonObject {
  const out = Object.create(null) as Record<string, JsonValue>;
  for (const part of parts) {
    for (const key of Object.keys(part)) {
      out[RESERVED.has(key) ? `${key}_` : key] = part[key]!;
    }
  }
  return Object.freeze(out);
}

function messageOf(message: unknown): string {
  if (typeof message === "string") return message;
  try {
    return String(message);
  } catch {
    return "[unreadable]";
  }
}

/** The largest distance from the epoch a `Date` can hold, in milliseconds. */
const MAX_TIME = 8.64e15;

/** The clock's value, or `Date.now()` when the clock throws or returns a time no `Date` can hold. */
function timeOf(root: Root): number {
  let time: unknown;
  try {
    time = root.now();
  } catch {
    return Date.now();
  }
  return typeof time === "number" && Number.isFinite(time) && Math.abs(time) <= MAX_TIME
    ? time
    : Date.now();
}

function flush(root: Root): Promise<void> {
  return (async () => {
    await Promise.all(root.pending);
    await Promise.all(root.sinks.map((sink) => callOptional(root, sink, "flush")));
  })().catch(() => {});
}

function close(root: Root): Promise<void> {
  root.closing ??= (async () => {
    await flush(root);
    for (const sink of root.sinks) await callOptional(root, sink, "close");
  })().catch(() => {});
  return root.closing;
}

function makeLogger(root: Root, bindings: JsonObject): Logger {
  const log = (level: LogLevel, message: string, argument: unknown): void => {
    if (rankOf(level) < root.threshold) return;
    if (root.inside) {
      if (!root.nestedReported) {
        root.nestedReported = true;
        report(NESTED_CALL);
      }
      return;
    }
    root.inside = true;
    try {
      const context = contextFields(root);
      const call = walkArgument(argument, root.redact);
      const record: LogRecord = Object.freeze({
        time: timeOf(root),
        level,
        message: messageOf(message),
        fields: merge(context, bindings, call),
      });
      write(root, record);
    } catch {
      // Unreachable by design; a log call never throws.
    } finally {
      root.inside = false;
    }
  };

  return Object.freeze({
    level: root.level,
    trace: (message: string, fields?: LogFields | Error) => log("trace", message, fields),
    debug: (message: string, fields?: LogFields | Error) => log("debug", message, fields),
    info: (message: string, fields?: LogFields | Error) => log("info", message, fields),
    warn: (message: string, fields?: LogFields | Error) => log("warn", message, fields),
    error: (message: string, fields?: LogFields | Error) => log("error", message, fields),
    fatal: (message: string, fields?: LogFields | Error) => log("fatal", message, fields),
    isEnabled: (level: LogLevel) => isLogThreshold(level) && rankOf(level) >= root.threshold,
    child(fields: LogFields): Logger {
      try {
        return makeLogger(root, merge(bindings, walkArgument(fields, root.redact)));
      } catch {
        return makeLogger(root, bindings);
      }
    },
    flush: () => flush(root),
    close: () => close(root),
  });
}

/**
 * Creates a logger. Throws a `TypeError` on a bad `level` or `redact` entry; nothing else
 * throws, now or later. With no `sinks` option it creates one `consoleSink()`.
 */
export function createLogger(options: LoggerOptions = {}): Logger {
  const level = options.level ?? "info";
  if (!isLogThreshold(level)) throw new TypeError(LEVEL_ERROR);
  const redact =
    options.redact === undefined ? DEFAULT_REDACT_LIST : normalizeRedactList(options.redact);
  const root: Root = {
    level,
    threshold: rankOf(level),
    sinks: Object.freeze([...(options.sinks ?? [consoleSink()])]),
    context: options.context,
    redact,
    now: options.now ?? Date.now,
    pending: new Set(),
    reported: new Set(),
    contextReported: false,
    nestedReported: false,
    inside: false,
    closing: undefined,
  };
  return makeLogger(root, EMPTY);
}
