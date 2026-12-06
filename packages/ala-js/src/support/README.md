Tier: 0

# support

Small shared code that more than one folder needs: a types only copy of the Standard Schema interface, and `isPlainObject`.

## Responsibility

Holds code that two or more folders share and that belongs to none of them. It appeared in scope 005 (spec 0006), when `config` became the second folder to need the Standard Schema types that `http` already used. It stays tiny on purpose: a helper moves here only when a second folder needs it.

## Public API

None of its own. This folder has no subpath. Its helper and its type are internal to `ala-js`. The type, `StandardSchemaV1`, reaches users through the folders that use it: `ala-js/http` and `ala-js/config` both export it again, so no public name moved when the file came here.

- `isPlainObject(value)` (spec 0008): true for an object made by a literal or `Object.create(null)`, not an array, a function, or a class instance. Moved here from `http/kernel.ts` when `core` became the second folder to need it.
- `StandardSchemaV1` (type): a types only copy of the Standard Schema interface, version 1 (https://standardschema.dev), with `InferInput` and `InferOutput`. Valibot, Zod, and ArkType implement it.

## Dependencies

None. A tier 0 folder imports no other folder.

## Contracts

None. The Standard Schema interface is an outside standard, copied as the specification asks, not a contract Ala defines.

## Testing requirements

`isPlainObject` runs through the `http` kernel tests (a `scopeMetadata` that returns a non plain value) and the `core` boot tests (a provider result that is not a plain object). The `http` kernel tests and the `config` tests exercise the interface through real validators, and `bun run outside-view` checks it survives the built `.d.ts` files.

## Compatibility policy

The copy follows version 1 of the standard. A new version of the standard would be added beside it, not swapped in, because both `ala-js/http` and `ala-js/config` expose the type.
