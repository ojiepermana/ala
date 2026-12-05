// The root export is an assembly point: it re-exports tier 0 and tier 1 folders only.
export {
  MIN_BUN_VERSION,
  assertSupportedRuntime,
  createApp,
  defineModule,
  serve,
} from "./core/index.ts";
export type {
  App,
  CreateAppOptions,
  Module,
  ModuleNeeds,
  ModuleSetupResult,
  RunningApp,
  ServeAppOptions,
} from "./core/index.ts";
