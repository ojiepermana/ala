# 0008. Rationale: application lifecycle and providers

The build spec is [index.md](./index.md). This file holds the reasoning.

## Context

The walking skeleton (spec 0004) gave Ala a synchronous `createApp` and a `serve` that stops on a signal. The container (spec 0005) added an async `build()` that must run before `createApp`. Since then every app has written the same glue by hand: build, call `createApp` inside a `try`, stop what was built if it throws. The reference `app.ts` carries that glue today.

Three earlier specs left work to this scope. Spec 0003 said a provider is a plain function from what it needs to the named values it adds, run in declared order (rule W4), and left a forced stop to this scope (E5). Spec 0005 fixed that `createApp` stays synchronous (S2), that there is one stop path (S4), and left open how a provider meets the container (S3). Spec 0007 left the logger passed twice in `main.ts`, with its closing hidden in a container binding.

The forces:

- The default path must stay flat. A small app should add a database without a class, a token, or a container.
- Async work at boot is real (opening a connection, importing a key), and a failure in the middle must not leak what was already opened.
- Tests build many apps side by side, so nothing may live in module level state.
- A shutdown that can hang forever is an operations problem: the platform kills the process without a flushed log line.
- Scopes 004, 007, and 008 are meant to be one design, so this scope must not grow a second wiring mechanism next to the container.

## Options considered

### Option 1: plain provider records, run in list order by a new async `bootApp`

A provider is `{ name, setup }`. `bootApp` runs them in list order, fills one record, and calls the unchanged `createApp`. The container joins as one provider through a small helper.

**Pros**:

- Matches rule W4 word for word, and keeps `createApp` synchronous (S2).
- The boot order is visible in one list in one file.
- The container stays optional, and an app without it loads none of it.
- One function owns cleanup, the stop order, and the logger.

**Cons**:

- The app author must list providers in a working order.
- A missing key is found only when its reader runs.
- Two app builders (`createApp`, `bootApp`) to document.

### Option 2: every provider is a container builder function

A provider is a function from builder to builder (seam S3). The container's graph gives the order, the cycle check, and the missing dependency check before anything is created.

**Pros**:

- One mechanism. Order is computed, and every missing dependency is reported before any factory runs.
- Nothing new to build: `build()` already cleans up after a failure.

**Cons**:

- The container becomes required for any app with a provider, which breaks progressive disclosure and rule W5 (the container stays behind `provide`).
- Every infrastructure value needs a token, including in a ten line app.
- Things that are not values (a hook that only starts or stops something) fit badly.

### Option 3: providers declare needs as data and are sorted

Each provider lists the keys it needs, and the framework sorts the list, checks for cycles, and reports every missing key up front.

**Pros**:

- Order in the list stops mattering, and all missing keys are reported before anything opens.

**Cons**:

- Needs are written twice, once as data and once in the `setup` argument type, and the two can drift.
- The real boot order is no longer readable from the file.
- It rebuilds the container's graph code a second time in `core`.

### Option 4: an async `createApp` with a `providers` option

**Pros**:

- One function to learn.

**Cons**:

- Breaks seam S2 and every existing `createApp` call and test.
- The quickstart app, which needs no provider, would have to await.

## Rationale

Option 1 is the only one that keeps the default path flat and still gives async boot one owner. Rule W4 already described it, so choosing anything else would reopen a settled decision. Option 2 is attractive because the graph checks come free, but it makes the optional machinery mandatory, which is the exact failure the three wiring scopes were designed together to avoid. With Option 1 an app that wants computed order and up front checks still gets them: it puts those bindings in the container, and the container is one provider.

The smaller calls, each with its runner up:

- **Hooks: `setup` and `stop` only.** Laravel splits register and boot because registration there is unordered. Here the list is the order, so one phase is enough. Runner up: a `start` hook, deferred until the queue or scheduler needs it.
- **Same key is an error.** A silent overwrite turns a typo into a wrong dependency. A test swaps a dependency by passing a different provider, which states intent. Runner up: an explicit override record.
- **The guard stays on until `setup` settles.** An async provider may read a key after an `await`, and the message should be the same.
- **The failing provider's own `stop` runs in cleanup when its result was invalid.** It has already opened what the hook releases.
- **The logger is not closed on a failed boot.** The caller needs it to report the failure. Ownership moves only when `bootApp` resolves.
- **`logger` is required in `bootApp`.** A default would make `core` load `logging` at run time, which spec 0007 (AC-16) and boundary rule 26 forbid, and a silent default would swallow stop failures. One line in `main.ts` is cheaper than a rule exception. Runner up: a lazy import of `createLogger` with a narrow exception to rule 26.
- **The booted app records its own stop failures.** It closes the logger as its last step, so anything `serve` wrote afterwards could miss a sink with a real `close`. `app.ownsLogger` tells `serve` not to write them a second time. Runner up: `serve` closes the logger on the signal path, which leaves a second owner.
- **A key added by a later provider gets its own type message.** Asking for it in `provide` would send you to a fix that fails at run time with the same key error.
- **The timer is cleared last.** A hung sink flush on the normal path must not defeat the limit, and one exit flag keeps the exit code free of races.
- **Boot has no time limit.** A hung `setup` is a bug to fix, not a state to recover from, and the platform's start timeout already covers it.
- **The scope opener reaches `createApp` without its `stop`.** Otherwise the container would stop twice, and the first time too early (right after the modules, before later providers that use its values).
- **One deadline, on the signal path only.** A limit per hook grows with the number of hooks and needs a rule for what a skipped hook leaves behind. Code that calls `running.stop()` can race it itself. The deadline ends in a process exit, so no engine needs a forced close and the `HttpEngine` contract stays as spec 0003 wrote it.
- **10 seconds.** The engine already resets a request silent for 10 seconds, so a healthy drain fits. It sits well under the 30 second grace period of Kubernetes. Runner up: 25 seconds.
- **The flush after a timeout is capped at 1 second.** A hung sink must not defeat the limit.
- **Plain `Error` with exact messages.** `core` throws plain errors today, and tests match on messages. A coded error class can come with scope 013.
- **`BootNeeds` checks key names.** It mirrors `ModuleNeeds`, puts the compile error on `provide` where the fix goes, and stays cheap for the type checker. The run time guard is the backstop.
- **The reference app gets `auditLogProvider`, not a signer.** It gives a real provider to provider dependency (the container needs the audit log) and a real reverse stop order. A signer would be built but used by nothing until scope 021.
