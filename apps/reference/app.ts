// Builds and exports the app. Importing this file opens no port and reads no
// environment variable; only main.ts does those things.

import { createApp } from "ala-js";
import { employee, memoryEmployeeStore } from "./modules/employee/index.ts";

export const app = createApp({
  provide: { employees: memoryEmployeeStore() },
  modules: [employee],
});
