import { defineModule } from "ala-js";
import type { Logger } from "ala-js/logging";
import { employeeRoutes } from "./routes.ts";
import { employeeService } from "./service.ts";
import type { EmployeeStore } from "./store.ts";

export { memoryEmployeeStore, type Employee, type EmployeeStore } from "./store.ts";

export const employee = defineModule({
  name: "employee",
  setup({ employees, logger }: { employees: EmployeeStore; logger: Logger }) {
    const service = employeeService(employees);
    const log = logger.child({ module: "employee" });
    return { routes: employeeRoutes(service, log), exports: { service } };
  },
});
