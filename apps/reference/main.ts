// The only file with side effects: read the config, serve the app, print where
// it listens. Run it with `bun apps/reference/main.ts` or `bun run start`.

import { serve, type RunningApp } from "ala-js";
import { app } from "./app.ts";
import { loadConfig, type Config } from "./config.ts";

function fail(error: unknown): never {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

let config: Config;
try {
  config = loadConfig();
} catch (error) {
  fail(error);
}

let running: RunningApp;
try {
  running = await serve(app, config);
} catch (error) {
  fail(error);
}

console.log(`Listening on ${running.url.href}`);
