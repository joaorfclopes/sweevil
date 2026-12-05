---
name: phase-planning
description: Use when planning a phase or writing any spec (Spec Kit specify, clarify, plan, tasks, analyze, security checklist; work units, handoff, kickoff message) or closing a phase out (`/security-review`, security gate, report, README). Runs in its own Opus/high session with the owner. Project facts come from `.claude/orchestration.md`.
---

# Phase planning and close-out

The project facts (spec and report files, open questions, docs to update, security doc, forced-`high` areas, README rules) are in `.claude/orchestration/planning.md` ("Planning and close-out"); the rest is in the project profile `.claude/orchestration.md`. Quoted section names below are theirs. Read both first.

Planning happens in its own session, with the owner, right before the phase starts, never ahead of time for several phases. Planning and close-out run on Opus at high effort. When the context guard warns, unless the owner already said to keep going: finish the current step, save decisions, what is done and the next step in the phase's handoff file, and end with one line for the owner: `continue from <path>` in a fresh Opus/high chat.

## Planning

Planning a phase means, in one docs PR, running Spec Kit (the profile's "Spec Kit" line in "Planning and close-out") in this order. The owner never types a `/speckit-*` command: this session runs each step by reading `.claude/skills/speckit-<step>/SKILL.md` in the workspace and following it (they are not model-invocable). Run Spec Kit's scripts from the workspace root (`cd <workspace> && …` in the same call), with `SPECKIT_PYTHON_EXECUTABLE` set as the profile says. Never run `speckit-implement`, and no Spec Kit git branches or workflows.

1. Read the roadmap row and the phase's draft (the phase specs line in "Planning and close-out"), the previous phase's report, decisions and open items, the constitution, and the code as it is now. Broad code searches where only the locations matter go to the project's read-only subagent (the profile's "Orca": one narrow question, the paths to start from, treat the answer as a lead), so this Opus session reads only the lines it needs.
2. Size: if the phase would not fit one specify → plan → tasks pass, propose to the owner a split into slices, each testable on its own, with its own folder and roadmap line.
3. `speckit-specify`, with `SPECIFY_FEATURE_DIRECTORY` set to the phase folder ("Planning and close-out") and the draft as input. Fill the preset's sections too: Security (entry points, threats, security ACs, as the security doc in "Planning and close-out" says) and the extra sections "Planning and close-out" lists.
4. `speckit-clarify`. Add to its questions the open questions the phase needs ("Planning and close-out") and each decision that is the owner's (security, data format, bundle, CPU, UX the design does not cover), each with a recommendation. Record owner decisions and defaults used in "Decisions before dispatch".
5. `speckit-plan`. Its Constitution Check must pass; a justified exception goes in Complexity Tracking.
6. `speckit-tasks`. Group the checklist tasks into the "Work units" table (one PR each, in order, with dependencies, tests first and `Effort`). `medium` is the default. `high` is forced for any unit that touches an area in the forced-`high` list ("Planning and close-out"). Another unit gets `high` only when it matches the hard-task list in `codex-dispatch` and cannot be split into medium jobs; a unit that is large but splittable (many files, one pattern) stays `medium` and `codex-dispatch` splits it. Write the reason next to each `high`. Do not set a model: `codex-dispatch` picks it per dispatch. `Effort` sets the floor for the unit's Codex dispatches and the builder's effort (`orchestrator` step 3.2). If the phase changes UI, the last unit is the frontend polish unit: it fixes every item in the "Frontend polish backlog" of `tasks.md` plus the minor bugs found in a final visual check of the phase's pages.
7. `speckit-analyze`, then fix every CRITICAL and HIGH finding in the files (analyze itself is read-only) and rerun it until none is left. Then `speckit-checklist` for security (`security` as its focus) and close every gap it finds in the spec.
8. Update the docs "Planning and close-out" lists where the plan changes them, and write the phase's handoff ("State files") for the implementation session. Its "Where things stand" holds the current state only, 10 lines at most.
9. Set the spec's `## State` to `Planned <date>`, point the roadmap's File column at the phase folder and delete the draft, and mark the phase planned in the README as "State files" says, then merge the PR.
10. When the planning PR is `MERGED`, without being asked, send the owner the orchestrator kickoff message below as a fenced block, filled in for the phase, saying it is ready and to open it in Orca on Sonnet at low effort. The owner opens a new Claude chat in Orca, picks Sonnet with low effort in its model menu, and pastes the message there (or types "fire phase <N>"); that chat becomes the orchestrator. The planning session never starts the orchestrator itself (no Orca worker, no new session) and never switches models.

```
fire phase <N>

You are the orchestrator for Phase <N> (<phase folder>, planned <date> in PR #<planning PR>; units in its `tasks.md`). Follow the `orchestrator` skill (`.claude/skills/orchestrator/SKILL.md`) → "Orchestrator":
1. Check main has PR #<planning PR> merged and <phase folder>/spec.md `## State` says Planned. Read <handoff path> and open PRs.
2. Bind the Orca Run `Phase <N>`. Run each task in a builder Orca worker in its own workspace (orchestrator skill, step 3).
3. Run all Phase <N> tasks <first task> to <last task> in order, one builder at a time, and stop only on the orchestrator skill's stop rules (PR closed or stuck, a worker stopped twice or stuck, usage ≥ 95%, or the phase close-out is next).
4. Ask me every worker question in the picker (multi-select, pick one) with its recommendation and screenshots shown inline. <tasks that need owner approval> need my screenshot approval.
```

## Security per phase

Per phase (the security doc in "Planning and close-out"): write the phase's threat review and security ACs before the first dispatch; at phase end run `/security-review` on the phase diff and check the security gate before calling the phase done.

## Close-out

In the phase close-out docs PR, without being asked: write the phase report (where the phase specs line in "Planning and close-out" puts it), set the spec's `## State` to `Closed <date>` with the report link, and update the README as "Planning and close-out" says.

The profile's "Planning and close-out" lists any further close-out steps (for example a full CI run on main).
