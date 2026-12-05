import { describe, expect, test } from "bun:test";
import { ScanError, scanImports } from "./scan.ts";

const specifiers = (source: string) => scanImports(source).map((ref) => ref.specifier);

describe("scanImports finds every import form", () => {
  test("static imports, with and without bindings", () => {
    const source = [
      'import a from "a";',
      'import { b, c as d } from "b";',
      'import * as e from "e";',
      'import f, { g } from "f";',
      'import "side-effect";',
      'import json from "./data.json" with { type: "json" };',
    ].join("\n");
    expect(scanImports(source)).toEqual([
      { specifier: "a", line: 1, typeOnly: false },
      { specifier: "b", line: 2, typeOnly: false },
      { specifier: "e", line: 3, typeOnly: false },
      { specifier: "f", line: 4, typeOnly: false },
      { specifier: "side-effect", line: 5, typeOnly: false },
      { specifier: "./data.json", line: 6, typeOnly: false },
    ]);
  });

  test("type only imports and exports are marked typeOnly", () => {
    const source = [
      'import type { A } from "a";',
      'import type B from "b";',
      'export type { C } from "c";',
      'export type * from "d";',
      'import { type E } from "e";',
    ].join("\n");
    expect(scanImports(source).map((ref) => [ref.specifier, ref.typeOnly])).toEqual([
      ["a", true],
      ["b", true],
      ["c", true],
      ["d", true],
      ["e", false],
    ]);
  });

  test("a default import named type is not type only", () => {
    expect(scanImports('import type from "t";')).toEqual([
      { specifier: "t", line: 1, typeOnly: false },
    ]);
    expect(scanImports('import type, { x } from "t";')[0]?.typeOnly).toBe(false);
  });

  test("re-exports", () => {
    const source = [
      'export * from "a";',
      'export * as ns from "b";',
      'export { c } from "c";',
      "export { local };",
      "export const x = 1;",
      'export default "not-a-module";',
    ].join("\n");
    expect(specifiers(source)).toEqual(["a", "b", "c"]);
  });

  test("dynamic import, import in type positions, and require", () => {
    const source = [
      'const a = await import("a");',
      'type B = import("b").Cache;',
      'let c: typeof import("c");',
      'const d = require("d");',
      'const e = await import("e", { with: { type: "json" } });',
    ].join("\n");
    expect(specifiers(source)).toEqual(["a", "b", "c", "d", "e"]);
  });

  test("the line is the line of the specifier in a multi line import", () => {
    const source = 'import {\n  a,\n  b,\n} from\n  "multi";\n';
    expect(scanImports(source)).toEqual([{ specifier: "multi", line: 5, typeOnly: false }]);
  });
});

describe("scanImports ignores what is not an import", () => {
  test("comments", () => {
    const source = [
      '// import a from "a";',
      '/* import b from "b";',
      '   require("c") */',
      'import real from "real";',
    ].join("\n");
    expect(scanImports(source)).toEqual([{ specifier: "real", line: 4, typeOnly: false }]);
  });

  test("strings and templates that look like imports", () => {
    const source = [
      "const a = 'import x from \"a\"';",
      'const b = "require(\\"b\\")";',
      'const c = `import d from "d"`;',
      'import real from "real";',
    ].join("\n");
    expect(specifiers(source)).toEqual(["real"]);
  });

  test("methods and properties named import or require", () => {
    const source = [
      'loader.import("a");',
      'obj?.require("b");',
      "const o = { import: 1, require: 2 };",
      "const m = import.meta.dir;",
      'this.#import("c");',
    ].join("\n");
    expect(specifiers(source)).toEqual([]);
  });

  test("a dynamic import whose argument is not a plain string", () => {
    const source = ["const a = await import(name);", 'const b = await import("x" + y);'].join("\n");
    expect(specifiers(source)).toEqual([]);
  });

  test("regular expression literals, including quotes and slashes inside", () => {
    const source = [
      'const a = /import x from "a"/;',
      "const b = x.match(/['\"]/g);",
      "const c = [/[/]/, /\\//];",
      "if (!/^a/.test(s)) {}",
      'function f() { return /"/; }',
      'import real from "real";',
    ].join("\n");
    expect(specifiers(source)).toEqual(["real"]);
  });

  test("division is not a regular expression", () => {
    const source = ["const a = b / c / d;", 'const e = (f) / 2; import g from "g";'].join("\n");
    expect(specifiers(source)).toEqual(["g"]);
  });

  test("a hashbang line", () => {
    expect(specifiers('#!/usr/bin/env bun\nimport a from "a";\n')).toEqual(["a"]);
  });
});

describe("template literal parts are scanned as code", () => {
  test("an import inside ${ } is found, nested to any depth", () => {
    const source = [
      'const a = `x ${await import("one")} y`;',
      'const b = `outer ${`inner ${require("two")} ${"}"}`} end`;',
      "const c = `${{ k: 1 }.k}`;",
      'import after from "after";',
    ].join("\n");
    expect(scanImports(source)).toEqual([
      { specifier: "one", line: 1, typeOnly: false },
      { specifier: "two", line: 2, typeOnly: false },
      { specifier: "after", line: 4, typeOnly: false },
    ]);
  });

  test("a regular expression right after ${ is skipped", () => {
    expect(specifiers('const a = `${/"/.source}`;\nimport b from "b";\n')).toEqual(["b"]);
  });

  test("line numbers stay right across multi line templates", () => {
    const source = 'const t = `a\nb\n${1}\nc`;\nimport x from "x";\n';
    expect(scanImports(source)).toEqual([{ specifier: "x", line: 5, typeOnly: false }]);
  });
});

describe("input still open at the end is a scan error", () => {
  const cases: [string, string][] = [
    ["string", 'import a from "a;\n'],
    ["block comment", "/* never closed\n"],
    ["template literal", "const a = `open\n"],
    ["template part", "const a = `x ${ 1 + \n"],
    ["regular expression", "const a = /open\n"],
  ];
  for (const [label, source] of cases) {
    test(label, () => {
      expect(() => scanImports(source)).toThrow(ScanError);
    });
  }

  test("the error names the line where the literal opened", () => {
    expect(() => scanImports('\n\nconst a = "x\n')).toThrow("opened on line 3");
  });
});

describe("line endings", () => {
  test("Windows line endings keep line numbers right", () => {
    const source = '// note\r\nimport a from "a";\r\n\r\nexport * from "b";\r\n';
    expect(scanImports(source).map((ref) => [ref.specifier, ref.line])).toEqual([
      ["a", 2],
      ["b", 4],
    ]);
  });

  test("a string continued with a backslash newline counts the line", () => {
    const source = 'const s = "a\\\nb";\nimport x from "x";\n';
    expect(scanImports(source)).toEqual([{ specifier: "x", line: 3, typeOnly: false }]);
  });
});

describe("review fixes: division after a value is not a regular expression", () => {
  const cases: [string, string][] = [
    ["non null assertion", "const h = size! / 2;"],
    ["chained assertions", "const h = a!! / 2;"],
    ["two assertions on one line", "const h = a! / 2 + b! / 3; // c"],
    ["indexed assertion", "const r = values[0]! / values[1]!;"],
    ["postfix increment", "const h = i++ / 2;"],
    ["postfix decrement", "i-- / 2; // c"],
    ["property named like a keyword", "const h = this.of / 2 / this.in;"],
    ["optional property named like a keyword", "const h = a?.delete / 2;"],
  ];
  for (const [label, line] of cases) {
    test(label, () => {
      expect(specifiers(`${line}\nimport after from "after";\n`)).toEqual(["after"]);
    });
  }

  test("a prefix ! still starts a regular expression", () => {
    const source = 'if (!/"/.test(s)) {}\nconst b = !/a/;\nimport after from "after";\n';
    expect(specifiers(source)).toEqual(["after"]);
  });

  test("a keyword before a slash still starts a regular expression", () => {
    expect(specifiers('function f() { return /"/; }\nimport after from "after";\n')).toEqual([
      "after",
    ]);
  });
});

describe("review fixes: imports that were invisible", () => {
  test("a spread of require or import is still an import", () => {
    const source = 'const a = [...require("one")];\nconst b = { ...(await import("two")) };\n';
    expect(specifiers(source)).toEqual(["one", "two"]);
    expect(specifiers('const c = [...import("three")];\n')).toEqual(["three"]);
  });

  test("a template literal with no ${ } part is a plain string", () => {
    expect(specifiers("const a = await import(`elysia`);\nconst b = require(`x`);\n")).toEqual([
      "elysia",
      "x",
    ]);
    expect(specifiers("const c = await import(`./${name}.ts`);\n")).toEqual([]);
  });

  test("escape sequences in a specifier are decoded", () => {
    const source = String.raw`import a from "elysia"; import b from "\x65\u{6c}ysia"; import c from "a\/b";`;
    expect(specifiers(source)).toEqual(["elysia", "elysia", "a/b"]);
  });
});

describe("re-review fixes: a regular expression after an arrow or an operator", () => {
  const cases: [string, string][] = [
    ["after an arrow, with quotes", "const f = (s) => /['\"]/.test(s);"],
    ["after an arrow, with a backtick", "const f = (s) => /`/.test(s);"],
    ["after an arrow, with a brace", "const f = (s) => /{/.test(s);"],
    ["after a plus", 'const s = "a" + /\'/.source;'],
    ["after a comparison", 'const b = x >= /"/.source.length;'],
    ["after a logical and", 'const b = ok && /"/.test(s);'],
    ["after a prefix increment of another value", "const n = ++i + /'/.source.length;"],
  ];
  for (const [label, line] of cases) {
    test(label, () => {
      expect(specifiers(`${line}\nimport after from "after";\n`)).toEqual(["after"]);
    });
  }
});
