// A fixture app for tests/shutdown.test.ts. It serves with signal handling on,
// prints `ready <url>` once listening, prints `held` when GET /hold reaches its
// handler, and releases that request when it reads a line from stdin. It also
// prints `signal` on each stop signal, so the test knows the first one landed.
// With `--fail-stop`, one module's stop hook rejects. With `--logger`, serve gets a logger.
// Spec 0008 adds: `--hang-stop` lists a last module, `hanger`, whose stop never settles and holds a timer;
// `--stop-timeout=<n>` passes `stopTimeout: n` to serve (`--stop-timeout=false` passes false);
// `--hang-flush` gives the logger a sink whose flush never settles.
// Review fix: `--boot` builds the app with bootApp, so the app owns the logger (`ownsLogger`) and
// serve gets no logger of its own; a provider "res" is added whose stop rejects under `--fail-stop`.

import { bootApp, createApp, defineModule, defineProvider, serve } from "../../src/index.ts";
import { createLogger, type LogSink } from "../../src/logging/index.ts";

let release: () => void = () => {};
const released = new Promise<void>((resolve) => (release = resolve));

const failStop = process.argv.includes("--fail-stop");
const hangStop = process.argv.includes("--hang-stop");
const hangFlush = process.argv.includes("--hang-flush");
const boot = process.argv.includes("--boot");
const timeoutArg = process.argv.find((arg) => arg.startsWith("--stop-timeout="))?.split("=")[1];
const stopTimeout =
  timeoutArg === undefined ? undefined : timeoutArg === "false" ? false : Number(timeoutArg);

// With `--logger` (spec 0007, AC-14), stop failures go to a sink whose write settles late, so
// the line reaches stdout only if serve awaits logger.flush() before it exits.
const lateSink: LogSink = {
  write: (record) =>
    Bun.sleep(50).then(() => {
      const error = record.fields.error as { message?: unknown } | undefined;
      console.log(`logged ${record.message} ${String(error?.message ?? record.fields.step)}`);
    }),
};
const stuckSink: LogSink = { write: () => {}, flush: () => new Promise(() => {}) };
// With `--boot`, records print at once, so a record written after the app closed its logger
// (which no flush would wait for) still shows up, and a test can see it was written twice.
const syncSink: LogSink = {
  write: (record) => {
    const error = record.fields.error as { message?: unknown } | undefined;
    console.log(`logged ${record.message} ${String(error?.message ?? record.fields.step)}`);
  },
};
const sinks = hangFlush ? [lateSink, stuckSink] : boot ? [syncSink] : [lateSink];
const logger =
  process.argv.includes("--logger") || hangFlush || boot ? createLogger({ sinks }) : undefined;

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

const hanger = defineModule({
  name: "hanger",
  setup: () => ({
    stop: () => {
      console.log("stop hanger");
      // A pending promise alone keeps nothing alive; the interval stands in for the open
      // connection a real hung hook waits on, so the process cannot end by itself.
      setInterval(() => {}, 1_000);
      return new Promise<void>(() => {});
    },
  }),
});

const res = defineProvider({
  name: "res",
  setup: () => ({
    async stop() {
      console.log("stop res");
      if (failStop) throw new Error("res stop failed");
    },
  }),
});

const modules = hangStop ? [holder, second, hanger] : [holder, second];
const app =
  boot && logger !== undefined
    ? await bootApp({ logger, providers: [res], modules })
    : createApp({ modules });
const running = await serve(app, {
  port: 0,
  hostname: "127.0.0.1",
  // A booted app hands serve its own logger through app.logger.
  logger: boot ? undefined : logger,
  ...(stopTimeout === undefined ? {} : { stopTimeout }),
});

for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => console.log("signal"));

console.log(`ready ${running.url.href}`);

void (async () => {
  for await (const _ of console) {
    release();
    break;
  }
})();
