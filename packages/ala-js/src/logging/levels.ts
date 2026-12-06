// The level order (spec 0007, AC-2).

import type { LogLevel, LogThreshold } from "./contracts.ts";

/** The six levels, lowest first. Frozen. */
export const LOG_LEVELS: readonly LogLevel[] = Object.freeze([
  "trace",
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
]);

const RANK: Readonly<Record<LogThreshold, number>> = Object.freeze({
  __proto__: null,
  trace: 0,
  debug: 1,
  info: 2,
  warn: 3,
  error: 4,
  fatal: 5,
  silent: 6,
} as Record<LogThreshold, number>);

/** Whether `value` is one of the six levels or `silent`. */
export function isLogThreshold(value: unknown): value is LogThreshold {
  return typeof value === "string" && Object.hasOwn(RANK, value);
}

/** The position of a threshold in the order. `silent` is above every level. */
export function rankOf(threshold: LogThreshold): number {
  return RANK[threshold];
}
