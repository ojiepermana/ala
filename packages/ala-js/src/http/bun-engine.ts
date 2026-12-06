// The native engine (spec 0003, rules E1 to E8). The vendor server object never
// leaves this file, and the public signature names only contract types (AC-1).

import type { Logger } from "../logging/index.ts";
import type { HttpApp, HttpEngine, RunningServer, ServeOptions } from "./contracts.ts";

/** The options of `bunEngine` (spec 0007). */
export interface BunEngineOptions {
  /** Receives the errors behind each bare 500. Without one they go to console.error. */
  readonly logger?: Logger | undefined;
}

/** Reports to the logger, or to console.error without one. */
function reporter(logger: Logger | undefined) {
  return (message: string, error: unknown): void => {
    if (logger === undefined) console.error(error);
    else logger.error(message, { error });
  };
}

/** The bare safety net answer (rule E4). It says nothing about the error. */
function failure(): Response {
  return new Response("Internal Server Error", {
    status: 500,
    headers: { "content-type": "text/plain" },
  });
}

/** Names the kind of a value, never its content. A throw here still ends in the bare 500. */
function describeValue(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "object") return value.constructor?.name ?? "an object";
  return typeof value;
}

/** Rule E4: a throw, a rejection, or a value that is not a Response becomes a bare 500. */
async function answer(
  app: HttpApp,
  request: Request,
  report: ReturnType<typeof reporter>,
): Promise<Response> {
  try {
    const response: unknown = await app.fetch(request);
    if (response instanceof Response) return response;
    report(
      "app.fetch did not resolve to a Response.",
      new TypeError(`app.fetch resolved to ${describeValue(response)}, which is not a Response.`),
    );
  } catch (error) {
    report("app.fetch failed.", error);
  }
  return failure();
}

/** Rule E7: a port is an integer from 0 to 65535, checked before binding. */
function checkPort(port: number): void {
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new RangeError(`port must be an integer from 0 to 65535, got ${String(port)}.`);
  }
}

/** The native engine, the default HttpEngine. Each serve call starts an independent server. */
export function bunEngine(engineOptions: BunEngineOptions = {}): HttpEngine {
  const report = reporter(engineOptions.logger);
  return {
    name: "bun",
    async serve(app: HttpApp, options: ServeOptions): Promise<RunningServer> {
      checkPort(options.port);
      // Only a fetch handler and no routes, so the app receives a plain Request (rules E1, E3).
      // A taken port throws here, which rejects this promise with nothing left listening (E7).
      // The error handler covers a Response the host cannot send, such as one whose body
      // was already read, so the host's own error page (which differs by NODE_ENV) never
      // reaches a client (E4, E6). `development` stays at its default on purpose: setting
      // it to false also turns on port reuse, and then a taken port no longer rejects (E7).
      const server = Bun.serve({
        port: options.port,
        ...(options.hostname === undefined ? {} : { hostname: options.hostname }),
        fetch: (request) => answer(app, request, report),
        error(error) {
          report("The server could not send a response.", error);
          return failure();
        },
      });
      const url = new URL(server.url.href);
      let stopping: Promise<void> | undefined;
      return {
        url,
        // Graceful: refuse new connections, drain requests in flight, then resolve (E5).
        stop() {
          stopping ??= server.stop();
          return stopping;
        },
      };
    },
  };
}
