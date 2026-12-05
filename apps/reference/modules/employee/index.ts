import { defineModule } from "ala-js";
import { employeeRoutes } from "./routes.ts";
import { employeeService } from "./service.ts";
import type { EmployeeStore } from "./store.ts";

export { memoryEmployeeStore, type Employee, type EmployeeStore } from "./store.ts";

export const employee = defineModule({
  name: "employee",
  setup({ employees }: { employees: EmployeeStore }) {
    const service = employeeService(employees);
    return { routes: employeeRoutes(service), exports: { service } };
  },
});
