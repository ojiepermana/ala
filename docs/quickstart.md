# Your first employee endpoint

**Design target, not installation instructions.** Ala is not published yet. This is the one page journey the framework should make possible. The commands and HTTP responses below are acceptance examples for the first slice, not claims about a working CLI.

1. **Start locally.** With the supported Bun version and the candidate Ala CLI available, run `ala new people`, `cd people`, then `ala make:module employee`. Use the API starter's local SQLite file. You should not need Docker, a database account, a global registry of services, or a frontend.
2. **Store a record.** Run `ala make:migration create_employees`. Define an `employees` table with an integer primary key `id` and a required text column `name`, then run `ala migrate`. In the employee module's infrastructure, add one parameterized insert and one lookup by ID. The data must survive an app restart.
3. **Expose the feature.** Register plain functions for `POST /employees` and `GET /employees/:id`. Accept a nonblank `name`; return only `id` and `name`. Define the input and public response once each. No controller, ORM model, or query builder is needed. The route calls the employee service, not the database driver.
4. **Try the API.** Run `ala serve`. Using the local address it prints (shown here as port 3000), create the first employee in an empty database:

   ```sh
   curl -i http://localhost:3000/employees -H 'Content-Type: application/json' -d '{"name":"Sam"}'
   ```

   Expect `201` and a body such as `{"id":1,"name":"Sam"}`. Use the returned ID in `GET /employees/1`; expect `200` and the saved record. Repeat the POST with `{"name":""}`. Expect `422` and a validation error that identifies `name`. Correct the value and try again.

5. **Prove it.** Run `bun test`. The feature test calls `app.fetch(new Request(...))` against a fresh SQLite database, with no listening port. It creates and reads a record, and checks that invalid input does not write another row.

**When this becomes runnable:** publish the tested install command and the exact migration, handler, registration and test snippets from the reference app here before using this page with newcomers. Start the clock in a clean directory with only the supported Bun version installed, before obtaining the candidate CLI. At least **4 of 5 JavaScript developers new to Ala** should be able to build the persistent endpoint, explain the validation error and pass the test **within 15 minutes each**, without Docker or maintainer help. Record elapsed time and where each person got stuck. The [scope index](./scope/index.md) distinguishes this trial from the separate SDK contract check; generating a client is not part of the timer.
