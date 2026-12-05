# sweevil Constitution

Principles only. Each points at the document that holds the detail; when they disagree, that document wins and this file is fixed to match. Fill the placeholders, or read and follow `.claude/skills/speckit-constitution/SKILL.md` to amend it.

## Core Principles

### I. The docs are the source of truth

Architecture, security and operations live in `docs/` (`AGENTS.md` "Source of truth"). Confirmed decisions are in `docs/roadmap.md` and `docs/architecture.md`. A spec MUST NOT contradict them; a plan that needs to change one updates that document in the same planning PR and marks the fact Confirmed, Assumption or Open (`CLAUDE.md` "Keep the spec true"). If the spec and the code disagree, stop and report it.

### II. Test first (NON-NEGOTIABLE)

Every work unit runs red then green (`AGENTS.md` "TDD: two dispatches per task"): failing tests for its acceptance criteria first, reviewed, then the smallest code that passes them. Tests are always generated in `tasks.md`; each work unit names the tests it writes first. A unit is done when `npm test && npm --prefix frontend test && npm --prefix frontend run build` is green.

### III. Security is planned, not bolted on

Each phase gets its threat review, entry points and security acceptance criteria before the first dispatch, and passes the security gate at close-out (`docs/security.md`). Every new entry point has at least one deny-case AC and, where it parses input, one invalid-input AC. Areas on the profile's forced-`high` list (`.claude/orchestration/planning.md`) are always planned at `high` effort.

### IV. The stack and boundaries hold

Code follows `AGENTS.md` "Code rules" and the boundaries in `docs/architecture.md`. A plan uses only libraries named there or already in the package manifest; any other is a decision for the owner before dispatch. sweevil is a live shop and booking site with anonymous clients and two admins: no public accounts, admin auth stays passkey-only, and every user-facing string ships in English and Portuguese.

### V. Claude plans, Codex implements

Specs, plans and tasks are written by Claude with the owner. Code is written by Codex through the orchestrator and `task-flow`, one work unit per pull request. `/speckit-implement` is not used.

### VI. Small, independently testable slices

`docs/roadmap.md` is the roadmap (the spec of specs). Normally one spec per phase; a phase too large for one specify → plan → tasks pass is split into slices, each with its own spec folder.

## Governance

This constitution changes only in a docs PR the owner approves. Amendments bump the version: MAJOR when a principle is removed or redefined, MINOR when one is added, PATCH for wording. `speckit-plan`'s Constitution Check and `speckit-analyze` treat a violation as CRITICAL; a justified exception goes in the plan's Complexity Tracking.

**Version**: 0.1.0 | **Ratified**: 2026-12-05 | **Last Amended**: 2026-12-05
