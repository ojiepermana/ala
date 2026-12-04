# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- The Ala workspace: a private Bun workspace root (`ala-workspace`) with a shared catalog for `typescript` and `@types/bun`, a strict shared TypeScript baseline, and the MIT license (see spec 0001).
- The `ala-js` package (version `0.0.0`). It ships TypeScript source for Bun plus `.d.ts` declarations built with `bun run build`, and exposes `MIN_BUN_VERSION` and `assertSupportedRuntime()` from the root export.
- A Bun version floor of 1.4.5. `assertSupportedRuntime()` throws a clear message when the runtime is older than 1.4.5 or is not Bun.
- The `create-ala` initializer stub behind `bun create ala`. Until Ala is released, it prints a notice and exits with code 1.
- `bun run outside-view`, a check that packs `ala-js`, installs it into a throwaway app, and proves the app runs, passes a strict `bun check`, and compiles to a working executable.
