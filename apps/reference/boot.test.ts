// Boot and stop of the reference app (spec 0008). The case where createApp
// fails after providers ran now lives in packages/ala-js/src/core/boot.test.ts,
// because bootApp owns that cleanup.

import { expect, test } from "bun:test";
import { createReferenceApp } from "./app.ts";
import { memoryEmployeeStore } from "./modules/employee/index.ts";
import { Employees } from "./wiring.ts";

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
