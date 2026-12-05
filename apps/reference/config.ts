// The app's config (spec 0004). This is the only place the app reads the
// environment. Scope 005 replaces it with the real config system.

import * as v from "valibot";

export interface Config {
  readonly port: number;
  readonly hostname: string;
}

const PORT_RULE = "PORT must be a whole number from 0 to 65535.";
const HOST_RULE = "HOST must not be blank.";

// Every check carries its own message, so no default message (which may repeat
// the received value) can reach the output.
const ConfigSchema = v.object({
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
});

/** An empty string counts as unset. */
const unsetIfEmpty = (value: string | undefined) => (value === "" ? undefined : value);

/** Reads `PORT` and `HOST`. Throws an Error that names the variable and the rule, never the value. */
export function loadConfig(env: Record<string, string | undefined> = Bun.env): Config {
  const result = v.safeParse(ConfigSchema, {
    PORT: unsetIfEmpty(env.PORT),
    HOST: unsetIfEmpty(env.HOST),
  });
  if (!result.success) {
    throw new Error(`Invalid configuration: ${result.issues[0].message}`);
  }
  return Object.freeze({ port: result.output.PORT, hostname: result.output.HOST });
}
