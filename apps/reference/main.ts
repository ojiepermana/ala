// The only file with side effects: read the config, create the logger, build
// and serve the app, print where it listens. Run it with
// `bun apps/reference/main.ts` or `bun run start`.

import { serve, type App, type RunningApp } from "ala-js";
import { scopeMetadata } from "ala-js/container";
import { consoleSink, createLogger } from "ala-js/logging";
import { createReferenceApp } from "./app.ts";
import { loadReferenceConfig, type Config } from "./config.ts";

function fail(error: unknown): never {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

let config: Config;
try {
  config = loadReferenceConfig();
} catch (error) {
  fail(error);
}

const logger = createLogger({
  level: config.log.level,
  sinks: [consoleSink(config.log.format === undefined ? {} : { format: config.log.format })],
  context: scopeMetadata,
});

let app: App;
try {
  app = await createReferenceApp({ logger });
} catch (error) {
  fail(error);
}

let running: RunningApp;
try {
  running = await serve(app, { ...config.http, logger });
} catch (error) {
  fail(error);
}

// The program's own output, not a log record: tests read this line.
console.log(`Listening on ${running.url.href}`);
