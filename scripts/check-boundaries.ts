// `bun run boundaries`: the boundary check (spec 0002, "Boundary check").
//
// Exit 0 with no violation, 1 with violations, 2 when the input cannot be read.
// The root is the folder above scripts/, unless a path is passed as the first
// argument (the tests use that).

import { join, resolve } from "node:path";
import { checkBoundaries, formatResult } from "./boundaries/check.ts";

const arg = process.argv[2];
const root = arg === undefined ? join(import.meta.dir, "..") : resolve(arg);

try {
  const result = await checkBoundaries(root);
  console.log(formatResult(result).join("\n"));
  if (result.violations.length > 0) process.exitCode = 1;
} catch (error) {
  console.error(`boundary check error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 2;
}
