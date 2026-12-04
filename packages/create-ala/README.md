# create-ala

The initializer behind `bun create ala <name>`. Ala is not released yet, so today it prints a notice and exits with code 1.

## Responsibility

Creates a new Ala app. Scope 015 builds the real initializer; scope 041 owns the templates it copies.

## Public API

The `create-ala` bin, run through `bun create ala <name>`. It has no `exports`.

## Dependencies

None of any kind.

## Contracts

None.

## Testing requirements

None for the stub. Scope 015 adds tests with the real initializer. Template tests stay out of the root `bun test`.

## Compatibility policy

Runs on Bun 1.4.5 or newer. Releases on one shared version with `ala-js` and every `@ala-js/*` package. The version is `0.0.0` until the first public release (`0.1.0`).
