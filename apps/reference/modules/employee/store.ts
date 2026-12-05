// A temporary in memory store. The employee proof replaces it with the `db`
// handle, and this file goes away then (spec 0004).

export interface Employee {
  readonly id: number;
  readonly name: string;
}

export interface EmployeeStore {
  insert(name: string): Promise<Employee>;
  find(id: number): Promise<Employee | undefined>;
}

/** A new, empty store on every call. Ids start at 1 and rise by 1. */
export function memoryEmployeeStore(): EmployeeStore {
  const rows = new Map<number, Employee>();
  let nextId = 1;
  return {
    async insert(name) {
      const employee: Employee = Object.freeze({ id: nextId++, name });
      rows.set(employee.id, employee);
      return employee;
    },
    async find(id) {
      return rows.get(id);
    },
  };
}
