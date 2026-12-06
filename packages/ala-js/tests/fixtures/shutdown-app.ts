// A fixture app for tests/shutdown.test.ts. It serves with signal handling on,
// prints `ready <url>` once listening, prints `held` when GET /hold reaches its
// handler, and releases that request when it reads a line from stdin. It also
// prints `signal` on each stop signal, so the test knows the first one landed.
// With `--fail-stop`, one module's stop hook rejects. With `--logger`, serve gets a logger.

import { createApp, defineModule, serve } from "../../src/index.ts";
import { createLogger, type LogSink } from "../../src/logging/index.ts";

let release: () => void = () => {};
const released = new Promise<void>((resolve) => (release = resolve));

const failStop = process.argv.includes("--fail-stop");

// With `--logger` (spec 0007, AC-14), stop failures go to a sink whose write settles late, so
// the line reaches stdout only if serve awaits logger.flush() before it exits.
const lateSink: LogSink = {
  write: (record) =>
    Bun.sleep(50).then(() => {
      const error = record.fields.error as { message?: unknown } | undefined;
      console.log(`logged ${record.message} ${String(error?.message)}`);
    }),
};
const logger = process.argv.includes("--logger") ? createLogger({ sinks: [lateSink] }) : undefined;

const holder = defineModule({
  name: "holder",
  setup: () => ({
    routes: [
      {
        method: "GET",
        path: "/hold",
        handler: async () => {
          console.log("held");
          await released;
          return { done: true, padding: "x".repeat(4096) };
        },
      },
    ],
    stop: () => console.log("stop holder"),
  }),
});

const second = defineModule({
  name: "second",
  setup: () => ({
    async stop() {
      console.log("stop second");
      if (failStop) throw new Error("second stop failed");
    },
  }),
});

const app = createApp({ modules: [holder, second] });
const running = await serve(app, { port: 0, hostname: "127.0.0.1", logger });

for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => console.log("signal"));

console.log(`ready ${running.url.href}`);

void (async () => {
  for await (const _ of console) {
    release();
    break;
  }
})();
