// The app's config (spec 0006). This is the only place the app reads the
// environment: `loadConfig` validates it once at startup and returns a frozen,
// typed object, and every problem is reported at once without any value.

import { loadConfig, secret, secretList } from "ala-js/config";
import { LOG_LEVELS } from "ala-js/logging";
import { isKey, isKeyList } from "ala-js/signing";
import * as v from "valibot";

const KEY_RULE = "must be base64: followed by 32 random bytes.";
const PORT_RULE = "must be a whole number from 0 to 65535.";
const HOST_RULE = "must not be blank.";
const LOG_LEVEL_RULE = "must be one of trace, debug, info, warn, error, fatal, silent.";
const LOG_FORMAT_RULE = "must be json or pretty.";

// Every check carries its own message, so no default message (which may repeat
// the received value) is needed. The object schema is not strict, because it
// receives the whole environment.
const schema = v.object({
  PORT: v.optional(
    v.pipe(
      v.string(PORT_RULE),
      v.regex(/^[0-9]+$/, PORT_RULE),
      v.transform(Number),
      v.maxValue(65535, PORT_RULE),
    ),
    "3000",
  ),
  HOST: v.optional(
    v.pipe(
      v.string(HOST_RULE),
      v.check((host) => host.trim() !== "", HOST_RULE),
    ),
    "127.0.0.1",
  ),
  // Spec 0007: the log threshold and format, case sensitive. An unset format means
  // pretty on a terminal and JSON otherwise.
  LOG_LEVEL: v.optional(v.picklist([...LOG_LEVELS, "silent"], LOG_LEVEL_RULE), "info"),
  LOG_FORMAT: v.optional(v.picklist(["json", "pretty"], LOG_FORMAT_RULE)),
  // Optional until a module signs something (scope 021 or 022). Both names are
  // secret by pattern, so their errors print fixed text, never these rules.
  APP_KEY: v.optional(
    v.pipe(
      v.string(KEY_RULE),
      v.check((value) => isKey(value), KEY_RULE),
    ),
  ),
  APP_PREVIOUS_KEYS: v.optional(
    v.pipe(
      v.string(KEY_RULE),
      v.check((value) => isKeyList(value), KEY_RULE),
    ),
  ),
});

/** Loads the config from `env`, or from `Bun.env` when it is not given. Throws a `ConfigError`. */
export const loadReferenceConfig = (env?: Record<string, string | undefined>) =>
  loadConfig({
    schema,
    ...(env === undefined ? {} : { env }),
    map: (values, { environment }) => ({
      environment,
      http: { port: values.PORT, hostname: values.HOST },
      log: { level: values.LOG_LEVEL, format: values.LOG_FORMAT },
      key: values.APP_KEY === undefined ? undefined : secret(values.APP_KEY),
      previousKeys: secretList(values.APP_PREVIOUS_KEYS),
    }),
  });

/** The app's config, read only. */
export type Config = ReturnType<typeof loadReferenceConfig>;
