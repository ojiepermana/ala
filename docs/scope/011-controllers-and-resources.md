# 011 - Controllers and Resources · needs a decision

[Scope index](./index.md) · Phase: M1

Controllers that receive their dependencies and the request, and resources that shape what goes back out.

**Done when:** a controller gets its services by constructor injection and the current request by injection; every response goes through one response abstraction; a resource turns a domain object into a stable JSON shape, for one item or a list; the reference app endpoints use both.

- [ ] Design it (spec): `/architect Controllers and Resources`

**PRD:** FR-005 · packages `controller`, `resources`
