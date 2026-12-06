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
   * (spec 0007). Also passed to the default engine. Without one they go to console.error.
   */
  readonly logger?: Logger | undefined;
}

export interface RunningApp {
  readonly url: URL;
  /** Stop the listener, then the app, without exiting the process. Safe to call twice. */
  stop(): Promise<void>;
}

const SIGNALS = ["SIGINT", "SIGTERM"] as const;

/** Starts `app` on the engine. Prints nothing and reads no environment variable. */
export async function serve(app: App, options: ServeAppOptions): Promise<RunningApp> {
  assertSupportedRuntime();
  const { logger } = options;
  const engine = options.engine ?? bunEngine({ logger });
  const running = await engine.serve(app, {
    port: options.port,
    ...(options.hostname === undefined ? {} : { hostname: options.hostname }),
  });

  let graceful: Promise<unknown[]> | undefined;
  /** Both steps run even if the first fails. Resolves to the failures. */
  const stopBoth = () => {
    graceful ??= (async () => {
      const failures: unknown[] = [];
      try {
        await running.stop();
      } catch (error) {
        failures.push(error);
      }
      try {
        await app.stop();
      } catch (error) {
        if (error instanceof AggregateError) failures.push(...(error.errors as unknown[]));
        else failures.push(error);
      }
      return failures;
    })();
    return graceful;
  };

  const onSignal = () => {
    if (graceful !== undefined) process.exit(1);
    void stopBoth().then(async (failures) => {
      for (const failure of failures) {
        if (logger === undefined) console.error(failure);
        else logger.error("Stop step failed.", { error: failure });
      }
      await logger?.flush();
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
        const failures = await stopBoth();
        if (failures.length > 0) {
          throw new AggregateError(failures, `${failures.length} stop step(s) failed.`);
        }
      })();
      return stopped;
    },
  };
}
