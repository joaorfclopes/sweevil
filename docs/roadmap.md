# Roadmap

The spec of specs: a shallow list of phases, each independently testable, normally one Spec Kit folder per phase (`specs/phase<N>-<slug>/`). A phase too large for one specify → plan → tasks pass is split into slices, each with its own folder and line here.

## Decisions and assumptions

Mark each fact **Confirmed**, **Assumption** or **Open**.

- sweevil is a live public shop and booking site for a tattoo studio; clients are anonymous and only two admins sign in: Confirmed
- Small fixes and dependency updates run outside phases (one PR each, `automerge` label); phases are for planned features: Confirmed
- The backlog to plan phases from is `TODO.md`: Assumption

## Phases

| Phase | Goal | File | State |
|---|---|---|---|
| 1 | Not chosen yet: pick from `TODO.md` with the owner at the first planning session | `specs/phase1-<slug>/` | Draft |

## Open questions

- Which `TODO.md` items make phase 1 (blocks phase 1)
