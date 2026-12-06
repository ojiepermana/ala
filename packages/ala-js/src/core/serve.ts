// serve (spec 0004, "serve"). It starts an app on an engine and owns the stop
// signals: the first SIGINT or SIGTERM stops the server, then the app, then
// exits; a second one exits at once.

import { bunEngine, type HttpEngine } from "../http/index.ts";
import type { Logger } from "../logging/index.ts";
import type { App } from "./app.ts";
import { assertSupportedRuntime } from "./runtime.ts";

export interface ServeAppOptions {
  readonly port: number;
  readonly hostname?: string | undefined;
  /** Defaults to the native engine. */
  readonly engine?: HttpEngine | undefined;
  /** Register the stop signal listeners. Defaults to true. Tests pass false. */
  readonly signals?: boolean | undefined;
  /**
   * Receives the stop failures after a signal, and is flushed before the process exits
   * (spec 0007). Also passed to the default engine. Defaults to `app.logger`. Without either
   * they go to console.error.
   */
  readonly logger?: Logger | undefined;
  /**
   * Milliseconds a signal driven shutdown may take, at most 2147483647. Default 10000. When it
   * runs out, `serve` records the step still running and exits with code 1. `false` turns the
   * limit off. `running.stop()` called by code has no limit.
   */
  readonly stopTimeout?: number | false | undefined;
}

export interface RunningApp {
  readonly url: URL;
  /** Stop the listener, then the app, without exiting the process. Safe to call twice. */
  stop(): Promise<void>;
}

const SIGNALS = ["SIGINT", "SIGTERM"] as const;
const DEFAULT_STOP_TIMEOUT = 10_000;
/** The largest delay setTimeout honors. */
const MAX_STOP_TIMEOUT = 2_147_483_647;
/** How long the timeout path waits for the final log flush. */
const TIMEOUT_FLUSH_MS = 1_000;

function stopTimeoutOf(value: unknown): number | false {
  if (value === undefined) return DEFAULT_STOP_TIMEOUT;
  if (value === false) return false;
  if (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= MAX_STOP_TIMEOUT
  ) {
    return value;
  }
  throw new Error(
    "stopTimeout must be false or a positive number of milliseconds, at most 2147483647.",
  );
}

/** Starts `app` on the engine. Prints nothing and reads no environment variable. */
export async function serve(app: App, options: ServeAppOptions): Promise<RunningApp> {
  assertSupportedRuntime();
  const stopTimeout = stopTimeoutOf(options.stopTimeout);
  const logger = options.logger ?? app.logger;
  const engine = options.engine ?? bunEngine({ logger });
  const running = await engine.serve(app, {
    port: options.port,
    ...(options.hostname === undefined ? {} : { hostname: options.hostname }),
  });

  const record = (failure: unknown) => {
    if (logger === undefined) console.error(failure);
    else logger.error("Stop step failed.", { error: failure });
  };

  /** The step of the signal path now running, for the timeout record. */
  let phase: "listener" | "app" | "flush" | undefined;
  const currentStep = () => (phase === "app" ? (app.stopStep ?? "app") : (phase ?? "app"));

  let graceful: Promise<unknown[]> | undefined;
  /**
   * Both steps run even if the first fails. Resolves to the failures. With `report`, a listener
   * failure is recorded at once, before `app.stop()` may close the logger.
   */
  const stopBoth = (report: boolean) => {
    graceful ??= (async () => {
      const failures: unknown[] = [];
      phase = "listener";
      try {
        await running.stop();
      } catch (error) {
        failures.push(error);
        if (report) record(error);
      }
      phase = "app";
      try {
        await app.stop();
      } catch (error) {
        const appFailures = error instanceof AggregateError ? (error.errors as unknown[]) : [error];
        failures.push(...appFailures);
        // A booted app records its own failures before it closes the logger.
        if (report && app.ownsLogger !== true) for (const failure of appFailures) record(failure);
      }
      return failures;
    })();
    return graceful;
  };

  /** Set by whichever path reaches its exit first, the normal one or the timeout. */
  let exiting = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** A booted app closes its own logger at the end of `app.stop()`; serve must not reuse it then. */
  const appClosesLogger = app.ownsLogger === true && logger === app.logger;
  /** True once the app's own close of `logger` has started, so a write would be lost. */
  const loggerClosing = () =>
    appClosesLogger && (phase === "flush" || (phase === "app" && app.stopStep === "logger"));

  const onTimeout = async (timeoutMs: number) => {
    if (exiting) return;
    exiting = true;
    const step = currentStep();
    if (logger === undefined || loggerClosing()) {
      console.error(`Shutdown did not finish in ${timeoutMs} ms. Still running: ${step}.`);
    } else {
      logger.error("Shutdown timed out.", { timeoutMs, step });
      await Promise.race([logger.flush().catch(() => {}), Bun.sleep(TIMEOUT_FLUSH_MS)]);
    }
    process.exit(1);
  };

  const onSignal = () => {
    if (graceful !== undefined) process.exit(1);
    if (stopTimeout !== false) timer = setTimeout(() => void onTimeout(stopTimeout), stopTimeout);
    void stopBoth(true).then(async (failures) => {
      phase = "flush";
      // A booted app already flushed and closed this logger inside app.stop().
      if (!appClosesLogger) await logger?.flush().catch(() => {});
      if (exiting) return;
      exiting = true;
      clearTimeout(timer);
      process.exit(failures.length > 0 ? 1 : 0);
    });
  };
  const signals = options.signals ?? true;
  if (signals) for (const signal of SIGNALS) process.on(signal, onSignal);
  const removeListeners = () => {
    for (const signal of SIGNALS) process.off(signal, onSignal);
  };

  let stopped: Promise<void> | undefined;
  return {
    url: running.url,
    stop() {
      stopped ??= (async () => {
        if (signals) removeListeners();
        const failures = await stopBoth(false);
        if (failures.length > 0) {
          throw new AggregateError(failures, `${failures.length} stop step(s) failed.`);
        }
      })();
      return stopped;
    },
  };
}
