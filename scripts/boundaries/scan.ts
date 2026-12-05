// The import scanner for the boundary check (spec 0002, "The import scanner").
//
// `Bun.Transpiler` drops `import type` and type positions, so this reads the
// text itself. It is a small tokenizer, not a parser: it skips comments,
// strings, templates, and regular expressions, keeps line numbers, and then
// matches the import and export forms on the token stream.

export type ImportRef = { specifier: string; line: number; typeOnly: boolean };

/** Thrown when a string, comment, template, or regular expression is still open at the end. */
export class ScanError extends Error {
  readonly line: number;

  constructor(message: string, line: number) {
    super(`${message} (opened on line ${line})`);
    this.name = "ScanError";
    this.line = line;
  }
}

type TokenKind = "name" | "string" | "template" | "regex" | "number" | "punct";
type Token = { kind: TokenKind; value: string; line: number };

// A slash after one of these starts a regular expression literal: the spec 0002
// list, plus operators (so `=> /re/` and `"a" + /re/` work). `!` counts only as a
// prefix: after a value it is a non null assertion and a slash after it divides
// (`size! / 2`). `++` and `--` are single tokens and are not listed, so
// `i++ / 2` divides.
const REGEX_AFTER_PUNCT = new Set([
  "${",
  "(",
  ",",
  "=",
  ":",
  "[",
  "!",
  "&",
  "|",
  "?",
  "{",
  "}",
  ";",
  "+",
  "-",
  "*",
  "%",
  "<",
  ">",
  "~",
  "^",
]);
// A slash after one of these keywords starts a regular expression literal, unless
// the name is a property (`this.of / 2`).
const REGEX_AFTER_NAME = new Set([
  "return",
  "typeof",
  "instanceof",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "case",
  "do",
  "else",
  "yield",
  "await",
]);

const isNameStart = (ch: string) => /[A-Za-z_$]/.test(ch) || ch > "\u007f";
const isNamePart = (ch: string) => /[\w$]/.test(ch) || ch > "\u007f";

const SIMPLE_ESCAPES: Record<string, string> = {
  n: "\n",
  t: "\t",
  r: "\r",
  b: "\b",
  f: "\f",
  v: "\v",
  "0": "\0",
};

/** The character for a hex code point, or undefined when it is not one. */
function code(hex: string | undefined): string | undefined {
  const value = hex === undefined ? Number.NaN : Number.parseInt(hex, 16);
  return Number.isNaN(value) || value > 0x10ffff ? undefined : String.fromCodePoint(value);
}

/** Decodes the escape whose letter is at `at` (just after `\\`): [text, characters read]. */
function decodeEscape(source: string, at: number): [string, number] {
  const letter = source[at]!;
  if (letter === "x") {
    const text = code(/^[\da-fA-F]{2}/.exec(source.slice(at + 1, at + 3))?.[0]);
    if (text !== undefined) return [text, 3];
  } else if (letter === "u" && source[at + 1] === "{") {
    const match = /^\{([\da-fA-F]+)\}/.exec(source.slice(at + 1));
    const text = code(match?.[1]);
    if (match && text !== undefined) return [text, 1 + match[0].length];
  } else if (letter === "u") {
    const text = code(/^[\da-fA-F]{4}/.exec(source.slice(at + 1, at + 5))?.[0]);
    if (text !== undefined) return [text, 5];
  }
  return [SIMPLE_ESCAPES[letter] ?? letter, 1];
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  // "brace" for a code block, "template" for a `${` part of a template literal.
  const stack: ("brace" | "template")[] = [];
  const templateLines: number[] = [];
  let i = 0;
  let line = 1;
  let newlineSinceToken = true;

  const push = (kind: TokenKind, value: string, tokenLine: number) => {
    tokens.push({ kind, value, line: tokenLine });
    newlineSinceToken = false;
  };

  // Reads template text from `i` (just after a backtick or a closing `}`) until the
  // closing backtick or the next `${`. Returns true when the template ended.
  const readTemplateText = (startLine: number): boolean => {
    while (i < source.length) {
      const ch = source[i]!;
      if (ch === "\\") {
        if (source[i + 1] === "\n") line++;
        i += 2;
        continue;
      }
      if (ch === "`") {
        i++;
        return true;
      }
      if (ch === "$" && source[i + 1] === "{") {
        i += 2;
        stack.push("template");
        templateLines.push(startLine);
        return false;
      }
      if (ch === "\n") line++;
      i++;
    }
    throw new ScanError("unterminated template literal", startLine);
  };

  // True when the token at `index` ends a value, so a following `/` divides.
  const endsValue = (index: number): boolean => {
    const token = tokens[index];
    if (token === undefined) return false;
    if (token.kind === "punct") {
      if (token.value === ")" || token.value === "]") return true;
      // A chain of non null assertions: `a!! / 2`.
      return token.value === "!" && endsValue(index - 1);
    }
    if (token.kind === "name") {
      return isPunct(tokens[index - 1], ".") || !REGEX_AFTER_NAME.has(token.value);
    }
    return true;
  };

  const regexAllowed = (): boolean => {
    const last = tokens.at(-1);
    if (last === undefined || newlineSinceToken) return true;
    if (last.kind === "punct") {
      if (last.value === "!") return !endsValue(tokens.length - 2);
      return REGEX_AFTER_PUNCT.has(last.value);
    }
    if (last.kind === "name") return !endsValue(tokens.length - 1);
    return false;
  };

  if (source.startsWith("#!")) {
    while (i < source.length && source[i] !== "\n") i++;
  }

  while (i < source.length) {
    const ch = source[i]!;
    const next = source[i + 1];

    if (ch === "\n") {
      line++;
      newlineSinceToken = true;
      i++;
      continue;
    }
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\f" || ch === "\v" || ch === "﻿") {
      i++;
      continue;
    }

    if (ch === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      const startLine = line;
      const end = source.indexOf("*/", i + 2);
      if (end === -1) throw new ScanError("unterminated block comment", startLine);
      for (let j = i; j < end; j++) if (source[j] === "\n") line++;
      i = end + 2;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const startLine = line;
      let value = "";
      i++;
      for (;;) {
        if (i >= source.length) throw new ScanError("unterminated string literal", startLine);
        const c = source[i]!;
        if (c === "\n") throw new ScanError("unterminated string literal", startLine);
        if (c === "\\") {
          const escaped = source[i + 1];
          if (escaped === "\n") line++;
          else if (escaped === "\r" && source[i + 2] === "\n") {
            line++;
            i++;
          } else if (escaped !== undefined) {
            const [text, length] = decodeEscape(source, i + 1);
            value += text;
            i += length + 1;
            continue;
          }
          i += 2;
          continue;
        }
        i++;
        if (c === ch) break;
        value += c;
      }
      push("string", value, startLine);
      continue;
    }

    if (ch === "`") {
      const startLine = line;
      i++;
      const begin = i;
      // A template with no `${` part is a plain string, so ``import(`x`)`` is seen.
      // An opened `${` part starts an expression.
      if (readTemplateText(startLine)) push("string", source.slice(begin, i - 1), startLine);
      else push("punct", "${", line);
      continue;
    }

    if (ch === "/") {
      if (regexAllowed()) {
        const startLine = line;
        let inClass = false;
        i++;
        for (;;) {
          if (i >= source.length || source[i] === "\n") {
            throw new ScanError("unterminated regular expression literal", startLine);
          }
          const c = source[i]!;
          if (c === "\\") {
            i += 2;
            continue;
          }
          i++;
          if (c === "[") inClass = true;
          else if (c === "]") inClass = false;
          else if (c === "/" && !inClass) break;
        }
        while (i < source.length && isNamePart(source[i]!)) i++;
        push("regex", "", startLine);
        continue;
      }
      push("punct", "/", line);
      i++;
      continue;
    }

    if (isNameStart(ch) || (ch === "#" && next !== undefined && isNameStart(next))) {
      const start = i;
      i++;
      while (i < source.length && isNamePart(source[i]!)) i++;
      push("name", source.slice(start, i), line);
      continue;
    }

    if (/\d/.test(ch) || (ch === "." && next !== undefined && /\d/.test(next))) {
      const start = i;
      i++;
      while (i < source.length && /[\w.]/.test(source[i]!)) i++;
      push("number", source.slice(start, i), line);
      continue;
    }

    if (ch === "{") {
      stack.push("brace");
      push("punct", "{", line);
      i++;
      continue;
    }
    if (ch === "}") {
      const top = stack.pop();
      i++;
      if (top === "template") {
        const startLine = templateLines.pop() ?? line;
        if (readTemplateText(startLine)) push("template", "", startLine);
        else push("punct", "${", line);
        continue;
      }
      push("punct", "}", line);
      continue;
    }

    if ((ch === "+" || ch === "-") && next === ch) {
      push("punct", ch + ch, line);
      i += 2;
      continue;
    }
    push("punct", ch, line);
    i++;
  }

  if (stack.includes("template")) {
    throw new ScanError("unterminated template literal", templateLines.at(-1) ?? line);
  }
  return tokens;
}

const isPunct = (token: Token | undefined, value: string) =>
  token?.kind === "punct" && token.value === value;
const isName = (token: Token | undefined, value: string) =>
  token?.kind === "name" && token.value === value;

/** Index of the token after the `}` that closes the `{` at `open`. */
function skipBraces(tokens: Token[], open: number): number {
  let depth = 0;
  for (let k = open; k < tokens.length; k++) {
    if (isPunct(tokens[k], "{")) depth++;
    else if (isPunct(tokens[k], "}")) {
      depth--;
      if (depth === 0) return k + 1;
    }
  }
  return tokens.length;
}

/** Reads `from "x"` at `k`, if it is there. */
function fromClause(tokens: Token[], k: number): Token | undefined {
  const specifier = tokens[k + 1];
  return isName(tokens[k], "from") && specifier?.kind === "string" ? specifier : undefined;
}

/** Reads `("x")` or `("x", ...)` at `k`, the call form of `import` and `require`. */
function callArgument(tokens: Token[], k: number): Token | undefined {
  const specifier = tokens[k + 1];
  const after = tokens[k + 2];
  if (!isPunct(tokens[k], "(") || specifier?.kind !== "string") return undefined;
  return isPunct(after, ")") || isPunct(after, ",") ? specifier : undefined;
}

/** Finds every module specifier in a TypeScript source text. */
export function scanImports(source: string): ImportRef[] {
  const tokens = tokenize(source);
  const refs: ImportRef[] = [];
  const add = (token: Token, typeOnly: boolean) =>
    refs.push({ specifier: token.value, line: token.line, typeOnly });

  for (let k = 0; k < tokens.length; k++) {
    const token = tokens[k]!;
    if (token.kind !== "name") continue;
    // `x.import(` and `x.require(` are method calls, not imports.
    // `x.import(` and `x.require(` are methods, but `...require(` is a spread.
    if (isPunct(tokens[k - 1], ".") && !isPunct(tokens[k - 2], ".")) continue;

    if (token.value === "require") {
      const specifier = callArgument(tokens, k + 1);
      if (specifier) add(specifier, false);
      continue;
    }

    if (token.value === "import") {
      const next = tokens[k + 1];
      if (isPunct(next, "(")) {
        const specifier = callArgument(tokens, k + 1);
        if (specifier) add(specifier, false);
        continue;
      }
      if (next?.kind === "string") {
        add(next, false);
        continue;
      }
      // `import type X from`, but not a default import named `type`.
      const afterType = tokens[k + 2];
      const typeOnly =
        isName(next, "type") && !isName(afterType, "from") && !isPunct(afterType, ",");
      let j = typeOnly ? k + 2 : k + 1;
      while (j < tokens.length) {
        const specifier = fromClause(tokens, j);
        if (specifier) {
          add(specifier, typeOnly);
          break;
        }
        const t = tokens[j]!;
        if (isPunct(t, "{")) j = skipBraces(tokens, j);
        else if (isPunct(t, "*") || isPunct(t, ",")) j++;
        else if (t.kind === "name" && t.value !== "from") j++;
        else break;
      }
      continue;
    }

    if (token.value === "export") {
      let j = k + 1;
      const typeOnly = isName(tokens[j], "type");
      if (typeOnly) j++;
      if (isPunct(tokens[j], "*")) {
        j++;
        if (isName(tokens[j], "as")) j += 2;
      } else if (isPunct(tokens[j], "{")) {
        j = skipBraces(tokens, j);
      } else {
        continue;
      }
      const specifier = fromClause(tokens, j);
      if (specifier) add(specifier, typeOnly);
    }
  }
  return refs;
}
