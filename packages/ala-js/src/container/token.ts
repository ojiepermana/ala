// Tokens (spec 0005). A token is a typed handle for a contract. Its identity is
// the object, and its name becomes the key in `provide`.

import { errors } from "./errors.ts";

/** A typed handle for a contract. `"~type"` is never set; it only carries T. */
export interface Token<T, Name extends string = string> {
  readonly name: Name;
  readonly "~type"?: T;
}

const NAME = /^[a-z][A-Za-z0-9]*$/;
/** Keys the guard view in `createApp` does not check, so a token may not use them. */
const RESERVED = new Set(["then", "toJSON"]);

/**
 * Makes a typed token: `token<Mailer>()("mailer")`. Two calls, because TypeScript cannot infer
 * the name while the type is given by hand. Throws on a name that is not camelCase.
 */
export function token<T>(): <const Name extends string>(name: Name) => Token<T, Name> {
  return (name) => {
    if (typeof name !== "string" || !NAME.test(name) || RESERVED.has(name)) {
      throw errors.name(String(name));
    }
    return Object.freeze({ name });
  };
}
