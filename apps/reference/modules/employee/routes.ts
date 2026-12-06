import { HttpError } from "ala-js/http";
import type { Logger } from "ala-js/logging";
import { get, post } from "ala-js/routing";
import * as v from "valibot";
import { AuditTrailToken } from "../../audit.ts";
import type { EmployeeService } from "./service.ts";

const NewEmployee = v.object({
  name: v.pipe(v.string(), v.trim(), v.nonEmpty("Name must not be blank")),
});

/** A positive whole number written in plain digits, or `NaN`. */
function parseId(raw: string): number {
  return /^[1-9][0-9]*$/.test(raw) ? Number(raw) : Number.NaN;
}

export function employeeRoutes(service: EmployeeService, log: Logger) {
  return [
    post("/employees", { body: NewEmployee, status: 201 }, async ({ body, scope }) => {
      const trail = scope.get(AuditTrailToken);
      trail.record("employee.create.started");
      const employee = await service.create(body.name);
      log.info("Employee created.", { employeeId: employee.id });
      trail.record("employee.created");
      return employee;
    }),
    get("/employees/:id", async ({ params }) => {
      const id = parseId(params.id);
      const employee = Number.isSafeInteger(id) ? await service.find(id) : undefined;
      if (employee === undefined) throw new HttpError(404);
      return employee;
    }),
  ];
}
