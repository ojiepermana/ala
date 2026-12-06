// containerProvider (spec 0008, AC-9): the container joins bootApp as one
// provider. It adds the built provide, opens a scope per matched request, and
// is stopped once, at its place in the reverse provider order.

import { describe, expect, test } from "bun:test";
import { bootApp, defineModule, defineProvider } from "../core/index.ts";
import { get } from "../routing/index.ts";
import { createLogger } from "../logging/index.ts";
import { createContainer, scopeMetadataToken, token, ContainerError } from "./index.ts";
import { containerProvider } from "./provider.ts";

const logger = () => createLogger({ sinks: [] });

describe("containerProvider (AC-9)", () => {
  test("adds the built provide, serves a scoped value, and stops once in reverse order", async () => {
    const log: string[] = [];
    const Greeting = token<string>()("greeting");
    const RequestId = token<string>()("requestId");
    const first = defineProvider({
      name: "prefix",
      setup: () => ({ provide: { prefix: "hi" }, stop: () => void log.push("stop prefix") }),
    });
    const wiring = containerProvider("wiring", ({ prefix }: { prefix: string }) =>
      createContainer()
        .singleton(Greeting, {
          make: () => `${prefix} there`,
          dispose: () => void log.push("dispose greeting"),
        })
        .scoped(RequestId, {
          needs: [scopeMetadataToken],
          make: (metadata) => String(metadata.requestId),
          dispose: () => void log.push("dispose scope"),
        }),
    );
    const greeter = defineModule({
      name: "greeter",
      setup: ({ greeting }: { greeting: string }) => ({
        routes: [get("/", ({ scope }) => ({ greeting, id: scope.get(RequestId) }))],
      }),
    });
    const app = await bootApp({
      logger: logger(),
      scopeMetadata: () => ({ requestId: "r1" }),
      providers: [first, wiring],
      modules: [greeter],
    });
    const response = await app.fetch(new Request("http://ala.test/"));
    expect(await response.json()).toEqual({ greeting: "hi there", id: "r1" });
    expect(log).toEqual(["dispose scope"]);
    await app.stop();
    await app.stop();
    expect(log).toEqual(["dispose scope", "dispose greeting", "stop prefix"]);
  });

  test("a ContainerError from build() fails the boot and earlier providers are stopped", async () => {
    const log: string[] = [];
    const Missing = token<string>()("missing");
    const Uses = token<string>()("uses");
    const first = defineProvider({
      name: "first",
      setup: () => ({ stop: () => void log.push("stop first") }),
    });
    const broken = containerProvider("wiring", () =>
      createContainer().singleton(Uses, { needs: [Missing], make: (value) => value }),
    );
    let failure: unknown;
    try {
      await bootApp({ logger: logger(), providers: [first, broken], modules: [] });
    } catch (error) {
      failure = error;
    }
    expect((failure as Error).message).toStartWith('Provider "wiring" failed during setup: ');
    expect((failure as Error).cause).toBeInstanceOf(ContainerError);
    expect(log).toEqual(["stop first"]);
  });

  test("the returned provider keeps its literal name", () => {
    const provider = containerProvider("wiring", () => createContainer());
    const name: "wiring" = provider.name;
    expect(name).toBe("wiring");
  });
});
