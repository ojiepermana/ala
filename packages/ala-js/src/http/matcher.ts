// The route matcher (spec 0004, "The matcher"). Patterns are `/` separated
// static segments and `:name` parameters, matched exactly, in declared order.

import type { HttpMethod, Route } from "./routes.ts";

type Segment =
  | { readonly kind: "static"; readonly text: string }
  | { readonly kind: "param"; readonly name: string };

export interface CompiledRoute {
  readonly route: Route;
  readonly segments: readonly Segment[];
}

export type MatchResult =
  | { readonly kind: "found"; readonly route: Route; readonly rawParams: Record<string, string> }
  | { readonly kind: "method"; readonly allow: readonly HttpMethod[] }
  | { readonly kind: "none" };

const PARAM_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

function invalid(path: string, reason: string): Error {
  return new Error(`Route path "${path}" is not valid: ${reason}`);
}

/** Splits a path into its segments. The root `/` has none. */
function split(path: string): string[] {
  return path === "/" ? [] : path.slice(1).split("/");
}

function compilePattern(path: string): Segment[] {
  if (!path.startsWith("/")) throw invalid(path, "it must start with /.");
  const names = new Set<string>();
  return split(path).map((text) => {
    if (text === "") throw invalid(path, "it has an empty segment.");
    if (text.startsWith(":")) {
      const name = text.slice(1);
      if (!PARAM_NAME.test(name)) {
        throw invalid(path, `parameter ":${name}" must match [A-Za-z_][A-Za-z0-9_]*.`);
      }
      if (names.has(name)) throw invalid(path, `parameter ":${name}" appears twice.`);
      names.add(name);
      return { kind: "param", name };
    }
    if (text.includes(":")) throw invalid(path, "a colon may only start a segment.");
    return { kind: "static", text };
  });
}

/** Two routes are duplicates when method and shape match, every parameter counting as one segment. */
function shapeKey(method: HttpMethod, segments: readonly Segment[]): string {
  const shape = segments.map((segment) => (segment.kind === "param" ? ":" : `/${segment.text}`));
  return `${method} ${shape.join("\u0000")}`;
}

/** Checks every pattern and duplicate up front, so a bad route fails at boot. */
export function compileRoutes(routes: readonly Route[]): CompiledRoute[] {
  const seen = new Set<string>();
  return routes.map((route) => {
    const segments = compilePattern(route.path);
    const key = shapeKey(route.method, segments);
    if (seen.has(key)) {
      throw new Error(`Two routes are declared for ${route.method} ${route.path}.`);
    }
    seen.add(key);
    return { route, segments };
  });
}

/** Raw (not yet decoded) parameter values when the path matches the pattern. */
function matchPath(segments: readonly Segment[], parts: readonly string[]) {
  if (segments.length !== parts.length) return undefined;
  const params: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const [index, segment] of segments.entries()) {
    const part = parts[index]!;
    if (segment.kind === "static") {
      if (segment.text !== part) return undefined;
    } else {
      if (part === "") return undefined;
      params[segment.name] = part;
    }
  }
  return params;
}

/** The first route that matches method and path, or why none does. */
export function match(
  compiled: readonly CompiledRoute[],
  method: string,
  pathname: string,
): MatchResult {
  const parts = split(pathname);
  const allow: HttpMethod[] = [];
  for (const { route, segments } of compiled) {
    const rawParams = matchPath(segments, parts);
    if (rawParams === undefined) continue;
    if (route.method === method) return { kind: "found", route, rawParams };
    if (!allow.includes(route.method)) allow.push(route.method);
  }
  return allow.length > 0 ? { kind: "method", allow } : { kind: "none" };
}
