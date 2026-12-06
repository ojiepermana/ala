// The HTTP boundary (spec 0003). Only Web standard types cross it, so engines
// stay replaceable. This file has no imports by design (AC-2).

/** Anything that turns a Web Request into a Web Response. An Ala app is one. */
export interface HttpApp {
  fetch(request: Request): Response | Promise<Response>;
}

export interface ServeOptions {
  /** The port to listen on. 0 asks the system for a free one. */
  port: number;
  /**
   * The interface to bind. When left out, the engine binds all interfaces and `url` uses `localhost`.
   * Pass it for a predictable `url`.
   */
  hostname?: string | undefined;
}

export interface RunningServer {
  /** Where the server listens, with the real port. */
  readonly url: URL;
  /** Refuse new connections, finish requests in flight, then resolve. Safe to call twice. */
  stop(): Promise<void>;
}

/** A replaceable host that serves an HttpApp. The native engine is the default; Elysia arrives in scope 009. */
export interface HttpEngine {
  /** A short name for logs and diagnostics, such as "bun". */
  readonly name: string;
  serve(app: HttpApp, options: ServeOptions): Promise<RunningServer>;
}

/** A typed handle a request scope resolves. The container's `Token` has this shape. */
export interface ScopeToken<T> {
  readonly name: string;
  readonly "~type"?: T;
}

/** The scope of one request: its scoped values, and a run() that carries its metadata. */
export interface RequestScope {
  get<T>(token: ScopeToken<T>): T;
  run<R>(fn: () => R): R;
  dispose(): Promise<void>;
}

/** What createApp needs to give each request a scope. A built container satisfies it by shape. */
export interface ScopeOpener {
  scope(metadata: Readonly<Record<string, unknown>>): RequestScope;
  stop?(): Promise<void>;
}
