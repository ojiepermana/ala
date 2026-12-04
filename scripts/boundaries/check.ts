// Ties the scanner, the workspace reader, and the rules together (spec 0002).

import { RULES, type Violation } from "./rules.ts";
import { readWorkspace } from "./workspace.ts";

export type { Violation } from "./rules.ts";
export { CheckError } from "./workspace.ts";

export type CheckResult = { filesRead: number; violations: Violation[] };

/** Runs every automated rule on the workspace at `root`. Throws CheckError on unreadable input. */
export async function checkBoundaries(root: string): Promise<CheckResult> {
  const workspace = await readWorkspace(root);
  const filesRead = workspace.packages.reduce((count, pkg) => count + pkg.files.length, 0);
  const violations = RULES.flatMap((rule) => rule(workspace)).toSorted(
    (a, b) =>
      (a.file < b.file ? -1 : a.file > b.file ? 1 : 0) || a.line - b.line || a.rule - b.rule,
  );
  return { filesRead, violations };
}

/** The lines the command prints for a result. */
export function formatResult({ filesRead, violations }: CheckResult): string[] {
  const files = `${filesRead} ${filesRead === 1 ? "file" : "files"}`;
  if (violations.length === 0) return [`No boundary violations in ${files}.`];
  const noun = violations.length === 1 ? "violation" : "violations";
  return [
    ...violations.map((v) => `${v.file}:${v.line} rule ${v.rule}: ${v.message}`),
    `${violations.length} boundary ${noun} in ${files}.`,
  ];
}
