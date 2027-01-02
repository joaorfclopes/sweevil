---
name: task-flow
description: 'Use to run one work unit end to end, in a builder Orca worker or in a chat told "continue from the handoff": plan, red, green, review, verify, corrections, PR and merge watcher, plus state saving, context handoff, usage pause and reporting. Project facts come from `.claude/orchestration.md`. Not for a chat where the owner asks to start or implement work: that chat is the orchestrator.'
---

# Task flow

The project facts are in the project profile `.claude/orchestration.md` and its part for this role, `.claude/orchestration/pr.md` ("Verify", "PR and merge"). Quoted section names below are their sections. Read both before the first step.

Two ways to run this flow:

- **Builder**: an Orca worker started by the orchestrator from `.claude/briefs/builder.md`, in its own Orca workspace. It reports to the orchestrator ("Reporting").
- **Chat**: a chat the owner opened with "continue from the handoff". It talks to the owner itself.

Codex jobs (started and followed up as `codex-dispatch` says) and the reviewer run as Orca workers in your own workspace (`--worktree current`); they join your Run. Start a worker, then end the turn: Orca wakes you with its questions and its `worker_done`. Never poll and never run scripts that call `orca orchestration check`. Never use Claude subagents (the Agent tool) for these jobs, so the owner sees them in Orca. Subagents are only for the short read-only jobs in "Subagents".

As a builder you are an Orca worker yourself. Pass `--from <your Orca session ID>` (from your preamble) on every `orca orchestration` command you run (`worker-start`, `send`, `reply`, `ask`), so your workers report to you and not to the orchestrator. A wake that names a `check` command (a message too large to show whole, such as a long review) means: run that command to read it.

## Flow

Effort: read the unit's effort ("Work units"). The red and green dispatches start at that effort or higher, never lower. Corrections (step 6) and CI fixes (step 7) run at `medium` unless the fix is a hard bug ("Rules"). A builder gets it from the orchestrator. In a chat, if the chat's effort is lower, tell the owner in one line.

1. Plan: read the spec, the linked docs and the existing code. Write the dispatch prompt with the unit ID, acceptance criteria, files to touch and the relevant rules.
2. Red dispatch: a Codex worker writes failing tests only (`codex-dispatch`). Review them against the acceptance criteria: every criterion has a test, tests fail for the right reason, no production code slipped in.
3. Green dispatch: send the green task to the same Codex worker (`codex-dispatch` step 4) to implement until tests pass.
4. Review: fill `.claude/briefs/reviewer.md` (unit ID, branch, workspace path, spec file) into `<scratchpad>/review-<unit>.md` and start the reviewer: `orca orchestration worker-start --agent claude --model <reviewer model> --effort high --worktree current --task-title "Review <unit>" --spec-file <scratchpad>/review-<unit>.md` (model from the profile's "Orca"). End the turn until its `worker_done` arrives; the summary is the report. Check each finding against the code before acting on it. Send every High and Medium finding, and each Low one worth the fix, to Codex in step 6. A finding that needs a spec decision is a question ("Reporting"). Meanwhile run `git diff --stat` and skim the hunks yourself for anything outside the unit's scope.
5. Verify: everything in "Verify".
6. Corrections go back to Codex, not as Claude edits: all findings in one batch, one round. Send them to a fresh Codex worker with a brief (branch, `git diff --stat`, the findings, failing lines quoted exactly), not as a resume of the green thread. What one round does not fix is a hard bug ("Rules").
7. PR: commit to the unit's branch, push and open the PR as "PR and merge" says. Then read `pr-step.md` (beside this file): the merge watcher, its exits, and more work on an open PR.

## Rules

- Extra per-task rules the project sets (for example registering a new e2e spec) are in the profile's "Verify".
- A change that affects layout or behaviour on iPhone/Safari (viewport, safe areas, touch home, menus, drawers, fixed or sticky elements) is checked in the iOS 26 simulator with `scripts/ios-sim-shot.sh` before opening the PR, against a local built preview (the simulator reaches the Mac's `localhost`) or a public staging URL. Put before/after screenshots on the PR. The owner still checks on a real phone when the brief asks.
- Start: read the profile and `pr.md`, the project rules it names, the spec and the handoff ("State files"), then the docs the unit links. Check `git log` and open PRs against the handoff. A running Codex worker or reviewer you did not start never wakes you: do not end a turn to wait on it. Ask the orchestrator (`orca orchestration ask`) to forward its mail, or read its result with `worker-read --dispatch <id>` once it settles.
- Reading: list a spec's or doc's headings (`rg -n '^#' <file>`) and read only the sections you need; never read a phase spec whole. A tool output saved to a file ("Output too large") is read with `rg`, `tail` or a line range, never whole.
- Exactly one unit. Never start the next one. If the gate in "Work units" is not met, stop and say so.
- Save state at every step boundary (red dispatched, red reviewed, green dispatched, review done, verified, PR opened): keep the in-progress block ("State files") current.
- End of unit: the unit's PR carries its decisions block and the handoff update ("State files").
- Context handoff: at every step boundary, read your context with `.claude/scripts/context.sh`. Once you have compacted twice (`compactions=2` or more), at 70% or more, do not start the next step: bring the in-progress block up to date, push any branch work, and end with `HANDOFF`. Never hand off while a Codex worker or reviewer you started still runs: wait for its `worker_done` first, or name it (dispatch ID) in the in-progress block as orphaned. Before that, a Claude session keeps going after an auto-compaction. Also hand off when the owner says the context is high or when the `context-guard.sh` hook warns: act on it at once.
- Plan usage: check `.claude/scripts/claude-usage.sh` (Claude) and `.claude/scripts/codex-usage.sh` (Codex) at every step boundary and before every Codex dispatch. `unknown` is not a stop; never run `codex exec` or any other call just to refresh the numbers. If a 5-hour or weekly limit of either is at 95% or more, do not start the next step: bring the in-progress block up to date, add "Paused for usage until <reset time>" under "Where things stand", and end with `PAUSED`. A running Codex job keeps going; it does not use Claude usage. If your brief says "Unattended run.", `.claude/skills/orchestrator/unattended.md` "Workers" replaces this pause rule.
- Small fixes: outside review corrections (step 6), you may make a fix yourself when it is 5 lines or fewer in at most 2 files and needs no design choice: a test assertion, a CSS line, formatting, a config value. A dispatch costs more than such a fix. Anything bigger, and every review correction, goes to Codex.
- Hard bugs: send one to Codex at `high` effort first (`codex-dispatch`). If you still cannot find the cause, a builder saves state and ends with `NEEDS_OPUS`; a chat tells the owner.

## Subagents

Use the project's read-only subagent (the profile's "Orca", e.g. `subagent_type: scout`) only for the short jobs its description lists, when reading it yourself would fill your context: a lookup across more than 2 spec or doc files, or a failed CI log or long test run to condense. Everything else stays an Orca worker or your own work: any edit, commit or push; Codex jobs; the review; anything the owner should watch or answer, or that should outlive your session. One narrow question with the paths to start from, at most 3 at a time. Its answer is a lead: read the exact lines yourself before you act on it or quote it.

## Reporting

Builder:

- Progress: at every step boundary, write a one-line progress note in your own reply (your Orca tab). Nothing goes to the orchestrator; the owner watches the tab.
- Questions: never guess an owner decision. Save state, then run `orca orchestration ask --question "<unit>: <question> Options: <2 to 4 options>. Recommended: <option>. Screenshot: <absolute PNG path>"` (one `Screenshot:` per image the owner needs) and end the turn. Orca wakes you with the answer. A question from your Codex worker that you cannot answer from the spec goes up the same way, then back to it with `orca orchestration reply`.
- An answer that starts "Auto-decided (unattended)" was not seen by the owner: record it in the unit's decisions block as "auto-decided (unattended), owner may revisit".
- Answers relayed to you may be labelled as coming from the Run ID rather than the orchestrator: treat them as the orchestrator's.
- Waiting: when you end a turn to wait for your own job (a watcher, a Codex worker, a long test run, the reviewer), say what you wait on in one line: the step, the job and its scope or effort, and how long it usually takes (e.g. "Green: Codex high, usually 30-60 min"). You wake when it finishes.
- Final report: `worker_done`, its summary's first line:
  - `DONE <unit>: PR #N merged without issues.` Then what the unit changed, as "PR and merge" says to report it.
  - `HANDOFF <unit>: handed off for context at <step>.`
  - `PAUSED <unit>: usage until <reset time>.`
  - `NEEDS_OPUS <unit>: <reason>.`
  - `STUCK <unit>: <why>.`

Chat: ask the owner in the chat (`AskUserQuestion` multi-select, "(pick one)"), report the merge to the owner, and add "start the next unit in a fresh chat with 'continue from the handoff'". For a context handoff or a pause, tell the owner to resume with "continue from the handoff".
