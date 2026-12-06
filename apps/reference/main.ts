// The only file with side effects: read the config, create the logger, boot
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

// From here the logger reports startup failures. It is handed over once: the
// booted app owns it, serve reads it from the app, and app.stop() closes it last.
let app: App;
try {
  app = await createReferenceApp({ logger });
} catch (error) {
  // bootApp already stopped what it opened, and leaves the logger open for this record.
  logger.fatal("Startup failed.", { error });
  await logger.close();
  process.exit(1);
}

let running: RunningApp;
try {
  running = await serve(app, config.http);
} catch (error) {
  // For example a taken port. app.stop() runs every provider hook, then closes the logger;
  // it records its own failures, so its rejection is ignored here.
  logger.fatal("Startup failed.", { error });
  await app.stop().catch(() => {});
  process.exit(1);
}

// The program's own output, not a log record: tests read this line.
console.log(`Listening on ${running.url.href}`);
