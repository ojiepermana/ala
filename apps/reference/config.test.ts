import { describe, expect, test } from "bun:test";
import { loadConfig } from "./config.ts";

describe("loadConfig (AC-11)", () => {
  test("defaults to 127.0.0.1:3000 when unset or empty, and is frozen", () => {
    const config = loadConfig({});
    expect(config).toEqual({ port: 3000, hostname: "127.0.0.1" });
    expect(Object.isFrozen(config)).toBe(true);
    expect(loadConfig({ PORT: "", HOST: "" })).toEqual({ port: 3000, hostname: "127.0.0.1" });
  });

  test("reads PORT and HOST", () => {
    expect(loadConfig({ PORT: "0", HOST: "0.0.0.0" })).toEqual({ port: 0, hostname: "0.0.0.0" });
    expect(loadConfig({ PORT: "65535" }).port).toBe(65535);
  });

  test.each(["abc", "-1", "65536", "1.5", " 80", "8080x", "99999999999"])(
    "PORT %p throws a message that names PORT and never the value",
    (value) => {
      let message = "";
      try {
        loadConfig({ PORT: value });
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        message = (error as Error).message;
      }
      expect(message).toBe("Invalid configuration: PORT must be a whole number from 0 to 65535.");
      expect(message).not.toContain(value.trim() || "\u0000");
    },
  );

  test("a blank HOST throws", () => {
    expect(() => loadConfig({ HOST: "   " })).toThrow(
      "Invalid configuration: HOST must not be blank.",
    );
  });
});
