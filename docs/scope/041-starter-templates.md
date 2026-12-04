# 041 - Starter Templates · needs a decision

[Scope index](./index.md) · Phase: M4

Starting points beyond the API template, for the common shapes of app. The generated sign in flows a starter can include are in [043](./043-authentication-starter.md).

**Done when:** `new` can create `api`, `web` and `fullstack` apps that boot, pass their tests and have safe production defaults. The API starter still runs the SQLite quickstart with no frontend dependencies. A starter that selects a frontend consumes the public API from its own project; opting into that template does not change what an API app installs.

- [ ] Design it (spec): `/architect Starter Templates`

## Requirements

These come from the product requirements (`BUN-PRD-001`, version 0.1.0) and are the input for the spec. The whole product is described in the [README](../../README.md).

**Templates**

- `templates/api`
- `templates/web`
- `templates/fullstack`

The `api` template is first built in [015](./015-scaffolding-and-generators.md).

**Product frame** (the part this scope covers)

- Product type: Full stack Application Framework

**Product principles** (the part this scope covers)

- Production Ready Defaults.

**Non goals** (the part this scope covers)

- Requiring Blade or server side templates.
- Requiring a specific frontend framework.

**Expected commands**

```bash
ala new my-app
```

**Milestones**

- M4 (Version 1.0): Starter templates.
