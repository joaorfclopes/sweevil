# Orchestration profile: sweevil

The generic orchestration layer reads this profile for every project fact it needs: the `orchestrator`, `task-flow`, `phase-planning` and `codex-dispatch` skills, the worker briefs (`.claude/briefs/`) and `.claude/scripts/`. Those files never name this project; a new project fact goes here. The profile is this core file plus one part file per role in `.claude/orchestration/`. Every role but the reviewer reads the core; it reads a part only when the index says so. The section names below and in the parts are the ones the generic files quote.

## Index

| Part | Sections | Read by |
|---|---|---|
| `.claude/orchestration/pr.md` | "Verify", "PR and merge", "Cleanup after merge" | builder, debugger; any session after a merge |
| `.claude/orchestration/review.md` | "Review checklist" | reviewer (its only profile file) |
| `.claude/orchestration/orchestrator.md` | "Orchestrator" | orchestrator |
| `.claude/orchestration/planning.md` | "Planning and close-out" | planning and close-out chats, and anyone sending the owner there |
| `.claude/orchestration/unattended.md` | "Provider fallback" | unattended runs only |

## Project

- Repo: GitHub `joaorfclopes/sweevil` (public). The main checkout is the parent of `git rev-parse --git-common-dir`.
- Default branch: `master`. Wherever a generic file (skills, briefs, scripts) says `main` or `origin/main`, use `master` and `origin/master`.
- Production: https://sweevil.pt (Heroku app `sweevil`); every push to `master` deploys it (`docs/operations.md`).
- Code rules, commands and the TDD flow: `AGENTS.md`. Owner rules: `CLAUDE.md` "Standing owner rules".
- Code changes go to Codex with the `codex-dispatch` skill. Claude edits directly only what `CLAUDE.md` "Claude's role here: manager" allows.

## Work units

- A work unit is one Codex task of a phase (IDs like `SW-T2`). A phase lists them in the "Work units" table of `specs/phase<N>-<slug>/tasks.md`, each grouping checklist tasks (`T001`…). "The phase spec" below is `spec.md` in the phase folder.
- Gate: the phase spec's `## State` says `Planned` with a date and the planning PR is merged. If not, start nothing: the phase must be planned first (`.claude/orchestration/planning.md`).
- Effort: the unit's `Effort` column (`medium` or `high`); `medium` when the table has no `Effort` column.
- What a unit builds: its row, the checklist tasks it groups in `tasks.md`, and the spec, `plan.md`, `data-model.md` and `contracts/` sections those name.
- The next unit: the handoff's "Where things stand".

## State files

- Handoff: `specs/phase<N>-<slug>/handoff.md`; the latest one whose "Where things stand" does not start with `- Not started` (a phase planned while the previous one runs; the orchestrator removes that line when the phase starts). Its "Where things stand" section holds the current state only, 10 lines at most: the last merged task and its PR, open branches, running Codex jobs or follow-ups, open owner checks and the next task. Each update replaces it; history lives in the phase spec's decisions blocks and git. The `SessionStart` `compact` hook in `.claude/settings.json` re-injects it after each compaction.
- In-progress block: "<task> in progress" under "Where things stand": the branch, the Orca workspace name, the Codex worker's `dispatch_id`, what is done, corrections already sent and the next action.
- Decisions: each task's PR adds its "T<N> decisions (<date>)" block to the phase spec (in `spec.md`, under `## Unit decisions` above `## State`).
- Tasks: each unit's PR ticks the checklist tasks of its row in `tasks.md`, and logs minor UI bugs it does not fix in its "Frontend polish backlog".
- README: each task's PR updates its phase's Roadmap line in `README.md` in the same PR, so the line is right the moment the task merges: `(planned <date>, in progress: <first task> to <this task> of <N> tasks merged)`. The first task's PR is the one that marks the phase in progress. The planning PR sets `(planned <date>)` and the close-out PR ticks the line (`phase-planning` skill).

## Debug

- Work in the workspace and on the branch the brief names. A fix that needs its own PR runs in its own Orca workspace off `origin/master` (the orchestrator starts the debugger there), with the `automerge` label.
- Never switch the branch of a workspace another worker uses.

## Orca

- CLI: `orca` (or `$ORCA_CLI_COMMAND` when set). The version-matched guide, `orca skills get orchestration`, only when a command fails or you need one not spelled out here.
- Repo selector for new workspaces: `--repo name:sweevil`, base `--base-branch origin/master`.
- New workspaces run the repo's setup hook (`npm install && npm --prefix frontend install --legacy-peer-deps`) beside the agent. Wait until `node_modules/.bin` exists before the first root `npm` command and `frontend/node_modules/.bin` before the first frontend command.
- Workspace names: the unit ID in lower case (`sw-t8`), `debug-<few words>` for a debugger's own workspace. The builder renames its branch to the unit's feature branch (`git branch -m feat/<unit-id>-<slug>`) before the first commit.
- Models: builder `claude-sonnet-5-5` at the unit's effort; Opus escalation and reviewer `claude-opus-5-5` at `high`; debugger `claude-opus-5-5`/`high` or `claude-sonnet-5-5`/`medium`; Codex as `codex-dispatch` says.
- Subagent: `scout` (`.claude/agents/scout.md`), read-only, on Haiku (`model: haiku` in its frontmatter). One narrow question per call, with the paths to start from; treat the answer as a lead and check it. `task-flow` "Subagents" has the full rules.
- Context limit for `.claude/scripts/context.sh`: 200000 tokens, the same as the `.claude/settings.json` hooks (`context-guard.sh 200000 70`, which waits for two compactions, `codex-thread-guard.sh 5`).
- Plan usage: Claude through `.claude/scripts/claude-usage.sh` (one tiny headless Haiku call, cached 10 min), Codex through `.claude/scripts/codex-usage.sh`. Both print `5h`, `weekly`, `max` used % and the `reset` epoch.
