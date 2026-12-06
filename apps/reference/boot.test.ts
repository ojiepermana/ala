// A boot error after build() (review finding): createReferenceApp must stop
// the container it built before it throws. createApp cannot fail with the
// reference wiring, so this file swaps in a createApp that throws on demand
// and otherwise calls the real one.

import { expect, mock, test } from "bun:test";
import * as alaJs from "ala-js";

// A plain copy taken before mocking: the namespace object is live and would
// point at the mock afterwards.
const real = { ...alaJs };
const realCreateApp = real.createApp;

let failNext: Error | undefined;
void mock.module("ala-js", () => ({
  ...real,
  createApp: (options: Parameters<typeof realCreateApp>[0]) => {
    const failure = failNext;
    failNext = undefined;
    if (failure !== undefined) throw failure;
    return realCreateApp(options);
  },
}));

const { createReferenceApp } = await import("./app.ts");
const { Employees } = await import("./wiring.ts");
const { memoryEmployeeStore } = await import("./modules/employee/index.ts");

test("a createApp error after build() disposes the singletons, then rethrows", async () => {
  const disposed: string[] = [];
  const boom = new Error("boot failed");
  failNext = boom;
  const boot = createReferenceApp({
    configure: (builder) =>
      builder.override(Employees, {
        make: () => memoryEmployeeStore(),
        dispose: () => void disposed.push("employees"),
      }),
  });
  await expect(boot).rejects.toBe(boom);
  expect(disposed).toEqual(["employees"]);
});

test("without a boot error the app is returned and nothing is disposed", async () => {
  const disposed: string[] = [];
  const app = await createReferenceApp({
    configure: (builder) =>
      builder.override(Employees, {
        make: () => memoryEmployeeStore(),
        dispose: () => void disposed.push("employees"),
      }),
  });
  expect(disposed).toEqual([]);
  await app.stop();
  expect(disposed).toEqual(["employees"]);
});
