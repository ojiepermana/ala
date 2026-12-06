import { describe, expect, test } from "bun:test";
import { ConfigError, isSecret, loadConfig } from "ala-js/config";
import { generateKey } from "ala-js/signing";
import * as v from "valibot";
import { loadReferenceConfig } from "./config.ts";

const PORT_LINE = "Invalid configuration:\n  PORT: must be a whole number from 0 to 65535.";

function messageOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    return (error as Error).message;
  }
  throw new Error("expected a ConfigError");
}

describe("loadReferenceConfig (spec 0006, AC-17)", () => {
  test("defaults to 127.0.0.1:3000 with no key when unset or empty, and is frozen", () => {
    const config = loadReferenceConfig({});
    expect(config.http).toEqual({ port: 3000, hostname: "127.0.0.1" });
    expect(config.environment).toBe("development");
    expect(config.key).toBeUndefined();
    expect(config.previousKeys).toEqual([]);
    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.http)).toBe(true);
    expect(loadReferenceConfig({ PORT: "", HOST: "", APP_KEY: "" }).http).toEqual({
      port: 3000,
      hostname: "127.0.0.1",
    });
  });

  test("reads PORT, HOST, NODE_ENV, and the keys as secrets", () => {
    const [key, old] = [generateKey(), generateKey()];
    const config = loadReferenceConfig({
      PORT: "0",
      HOST: "0.0.0.0",
      NODE_ENV: "production",
      APP_KEY: key,
      APP_PREVIOUS_KEYS: ` ${old} ,`,
    });
    expect(config.http).toEqual({ port: 0, hostname: "0.0.0.0" });
    expect(config.environment).toBe("production");
    expect(isSecret(config.key)).toBe(true);
    expect(config.key?.reveal()).toBe(key);
    expect(config.previousKeys.map((k) => k.reveal())).toEqual([old]);
    expect(JSON.stringify(config)).not.toContain(key.slice(7));
    expect(loadReferenceConfig({ PORT: "65535" }).http.port).toBe(65535);
  });

  test.each(["abc", "-1", "65536", "1.5", " 80", "8080x", "99999999999"])(
    "PORT %p names PORT and never the value",
    (value) => {
      const message = messageOf(() => loadReferenceConfig({ PORT: value }));
      expect(message).toBe(PORT_LINE);
      expect(message).not.toContain(value.trim());
    },
  );

  test("a blank HOST is reported", () => {
    expect(messageOf(() => loadReferenceConfig({ HOST: "   " }))).toBe(
      "Invalid configuration:\n  HOST: must not be blank.",
    );
  });

  test("a bad key and a bad PORT are reported together, without either value", () => {
    const message = messageOf(() =>
      loadReferenceConfig({ PORT: "abcdef", APP_KEY: "short-key", APP_PREVIOUS_KEYS: "nope,nada" }),
    );
    expect(message).toBe(`${PORT_LINE}\n  APP_KEY: is invalid.\n  APP_PREVIOUS_KEYS: is invalid.`);
    for (const value of ["abcdef", "short-key", "nope", "nada"]) {
      expect(message).not.toContain(value);
    }
  });
});

// Spec 0007, AC-15: the log settings.
describe("LOG_LEVEL and LOG_FORMAT (spec 0007, AC-15)", () => {
  test("default to info and no format when unset or empty", () => {
    expect(loadReferenceConfig({}).log).toEqual({ level: "info", format: undefined });
    expect(loadReferenceConfig({ LOG_LEVEL: "", LOG_FORMAT: "" }).log).toEqual({
      level: "info",
      format: undefined,
    });
  });

  test.each(["trace", "debug", "info", "warn", "error", "fatal", "silent"])(
    "LOG_LEVEL=%s is accepted",
    (level) => {
      expect(loadReferenceConfig({ LOG_LEVEL: level }).log.level).toBe(level);
    },
  );

  test("LOG_FORMAT json and pretty are accepted, and the log object is frozen", () => {
    const config = loadReferenceConfig({ LOG_FORMAT: "pretty" });
    expect(config.log.format).toBe("pretty");
    expect(loadReferenceConfig({ LOG_FORMAT: "json" }).log.format).toBe("json");
    expect(Object.isFrozen(config.log)).toBe(true);
  });

  test("bad values are reported together, each with its rule, never the value", () => {
    const message = messageOf(() => loadReferenceConfig({ LOG_LEVEL: "Warn", LOG_FORMAT: "JSON" }));
    expect(message).toBe(
      "Invalid configuration:\n" +
        "  LOG_LEVEL: must be one of trace, debug, info, warn, error, fatal, silent.\n" +
        "  LOG_FORMAT: must be json or pretty.",
    );
  });
});

describe("loadConfig with a real validator (spec 0006, AC-4)", () => {
  test("a Valibot default message that repeats the received value is scrubbed", () => {
    const schema = v.object({ MODE: v.picklist(["fast", "slow"]) });
    for (const value of ["medium-speed", 'quote"inside']) {
      const message = messageOf(() =>
        loadConfig({ schema, map: (values) => values, env: { MODE: value } }),
      );
      expect(message).toStartWith("Invalid configuration:\n  MODE: ");
      expect(message).toContain("[redacted]");
      expect(message).not.toContain(value);
      expect(message).not.toContain(JSON.stringify(value).slice(1, -1));
    }
  });

  test("a secret that is a prefix of a longer secret leaves no tail behind", () => {
    const schema = v.object({ MODE: v.picklist(["fast"]) });
    const message = messageOf(() =>
      loadConfig({
        schema,
        map: (values) => values,
        env: { MODE: "sk-12345678", API_TOKEN: "sk-1234" },
      }),
    );
    expect(message).not.toContain("5678");
    expect(message).not.toContain("sk-");
  });
});
