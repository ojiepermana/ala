# Verify ledger: spec 0003 (contracts-002), commit f3236fd, Bun 1.4.5, macOS

Verdict: PASS. Every AC met with evidence. Library mode: the public API was exercised by scratch scripts (`scratchpad/verify.ts`, `scratchpad/wire.ts`) importing `packages/ala-js/src/http/index.ts`, plus curl on the wire, plus negative probes.

| AC | Evidence | Verdict |
|---|---|---|
| AC-1 | `bun run outside-view`: "ok 3 dist/http declaration files name no vendor type". Negative probe: doc comment "Wraps Bun.serve" added to `bunEngine` → outside view exit 1, `dist/http/bun-engine.d.ts:2` reported; reverted. `grep Bun.serve contracts.ts` → no hit. `bun-engine.d.ts` is `export declare function bunEngine(): HttpEngine;` | met |
| AC-2 | `grep -c ^import contracts.ts` → 0. `src/http` imports only `./contracts.ts` and `./bun-engine.ts`. `bun run boundaries` → "No boundary violations in 14 files." `dependencies`/`peerDependencies` undefined in ala-js manifest. No lockfile change. | met |
| AC-3 | verify.ts: url `http://127.0.0.1:59130/` (real port). Echo of POST `/echo?x=1&y=2` with header and body `[0,255,195,40]`: `isRequest:true`, absolute url, method POST, query, header `hdr`, bytes intact. curl `-i`: `201 Created`, both `set-cookie: a=1` and `b=2`, body `body`. | met |
| AC-4 | verify.ts: `/throw`, `/reject`, `/value` → `500 text/plain "Internal Server Error"`; console.error got 3 calls (SECRET-1, SECRET-2, TypeError "resolved to number"); next request 200. Ports 70000, -1, 0.5 → `RangeError`. Taken port → `Error EADDRINUSE`. curl `/boom` → bare 500, no secret in body. | met |
| AC-5 | verify.ts: stop while held → not resolved after 100 ms; new request `refused ECONNREFUSED`; held response "held done"; stop resolved 0 ms after release; second stop ok. Idle keep alive from earlier requests did not hold stop. | met |
| AC-6 | verify.ts: chunk "A" read before gate opened, "B" only after. curl `/empty` → `204 No Content`, no body. Two Set-Cookie and binary body as AC-3. Suite check "passes a streamed body through" uses gate promises (chunk N+1 only after the client read N). | met |
| AC-7 | `bun test packages/ala-js` 24 pass; `bun test --parallel packages/ala-js` 24 pass. Self test: leaking, buffering, early stop engines each make their check reject (probe showed the failing assertions: body `Error: secret...` vs `Internal Server Error`; `stopped` true vs false). `import type` source test passes. | met |
| AC-8 | `exports["./http"]` and `["./testing"]` keys `@ala-js/source,types,bun` with the spec's exact paths. Outside view: `bun index.ts` printed `"1.4.5\n200"`, `bun check` passed (strict app), compiled executable printed `"1.4.5\n200"`; suite assigned to the typed constant, never called; steps via Bun.spawn with 30 s timeout. | met |
| AC-9 | `src/index.test.ts` (root export exactly two keys) passes. `http/README.md` line 1 `Tier: 1`, `testing/README.md` line 1 `Tier: 3`, both six headings (rule 23 clean), testing Dependencies bullet ``- `http`: the engine contract the suite checks.`` | met |
| AC-10 | Probe: tier 1 `events` folder with `import type` of `../http/index.ts` → `bun run boundaries` exit 1, "rule 24: folder events is tier 1 and imports folder http"; removed, back to exit 0. `check.test.ts` rule 24 block: fail, import type fail, pass cases. | met |

Pack (`bun pm pack --dry-run`): `src/http/*`, `src/testing/*`, `dist/http/*`, `dist/testing/*` included; `tests/` and `*.test.ts` excluded.
