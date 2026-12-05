// The employee service. It knows nothing about HTTP: a missing employee is
// `undefined`, and the route decides what that means.

import type { EmployeeStore } from "./store.ts";

export function employeeService(store: EmployeeStore) {
  return {
    create: (name: string) => store.insert(name),
    find: (id: number) => store.find(id),
  };
}

export type EmployeeService = ReturnType<typeof employeeService>;
