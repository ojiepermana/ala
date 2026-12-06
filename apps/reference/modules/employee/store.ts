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

/**
 * A new, empty store on every call. Ids come from `nextId`; without it they start at 1 and rise
 * by 1. `close()` empties the store.
 */
export function memoryEmployeeStore(nextId?: () => number): EmployeeStore & { close(): void } {
  const rows = new Map<number, Employee>();
  let counter = 1;
  const makeId = nextId ?? (() => counter++);
  return {
    async insert(name) {
      const employee: Employee = Object.freeze({ id: makeId(), name });
      rows.set(employee.id, employee);
      return employee;
    },
    async find(id) {
      return rows.get(id);
    },
    close() {
      rows.clear();
    },
  };
}
