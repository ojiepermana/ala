Tier: 1

# core

The kernel folder. Today it holds the Bun version floor.

## Responsibility

Decides whether the current runtime can run Ala. Scopes 002, 007, and 008 add the application kernel here.

## Public API

Re-exported from the root export `ala-js`:

- `MIN_BUN_VERSION`: the string `"1.4.5"`.
- `assertSupportedRuntime()`: throws an `Error` with a reason when the runtime is not Bun, or is older than `MIN_BUN_VERSION`. App boot (scope 007) and the CLI entry (scope 014) call it first.

`unsupportedRuntimeReason` in `runtime.ts` is internal.

## Dependencies

None. It uses only the `Bun` global.

## Contracts

None.

## Testing requirements

`runtime.test.ts` covers the reason function: the floor version is accepted, an older version gives the upgrade message, and a missing version gives the "not Bun" message.

## Compatibility policy

The floor rises only through an update to spec 0001. The messages are part of the user facing behavior; change them only with a changelog entry.
