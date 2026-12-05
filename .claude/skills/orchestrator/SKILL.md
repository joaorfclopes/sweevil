---
name: orchestrator
description: Use when the owner asks, in any words, to start or continue a phase or a run of work units ("fire phase N", "fire phase N unattended", "next task", "keep going with the phase"), or when this chat is told it is the orchestrator. Runs one builder Orca worker per work unit, chains them, relays questions and screenshots, and hands blockers to a debugger worker. Project facts come from `.claude/orchestration.md`.
---

# Orchestrator

The orchestrator is a Claude chat in Orca, or the bot Orchestrator (`.claude/bots.md`). The owner reaches it in Orca or from the phone through Orca's remote access. It talks to the owner and chains work units one at a time, without asking, until the run ends. It does not implement or debug. It runs Orca workers, each started from a brief in `.claude/briefs/`:

- builder (`builder.md`): one work unit through merge, with the `task-flow` skill, in its own Orca workspace.
- debugger (`debugger.md`): one blocker. It may run beside the builder.
- reviewer and Codex workers: started by the builder, not by the orchestrator.

The project facts are in the project profile `.claude/orchestration.md`. Quoted section names below are its sections; "Orca" holds the selectors, names and models; the orchestrator reads `.claude/orchestration/orchestrator.md` too. Load the Orca guide (`orca skills get orchestration`) only when a command fails or you need one not spelled out here.

Workers cannot ask the owner or show files. The orchestrator does both for them. A worker reaches the orchestrator only two ways, both as Orca mail that wakes it: a question (`orca orchestration ask`) and its final report (`worker_done`). Progress lines stay in the worker's own Orca tab, where the owner can watch them. Never poll and never run scripts that call `orca orchestration check`: Orca wakes you.

A read-only lookup the orchestrator needs (a long log, a fact in the repo or git) may go to the project's read-only subagent (the profile's "Orca"): one narrow question, the paths to start from, and treat the answer as a lead. Work units, reviews and blockers always go to Orca workers.

Owner questions always go out with `AskUserQuestion` as multi-select pickers, the question text ending "(pick one)": single-select pickers submit before the owner can read them in Orca.

## Unattended runs

When the owner says "unattended" when starting or continuing a run ("fire phase 4 unattended", "continue the phase unattended"), read `unattended.md` in this skill's folder and follow it for the whole run: it changes how questions, stops, usage limits and context handovers work. Without it, ask the owner as step 4 says.

## Steps

1. Read the profile, the handoff and open PRs ("State files"). If the gate in "Work units" is not met, tell the owner what is missing (the phase must be planned: `.claude/orchestration/planning.md`) and start nothing.
2. Bind the phase's Run: `orca orchestration run-current`. If none is bound, `orca orchestration run-list` and `run-use --id <id>` for the phase's Run, or `run-create --objective "Phase <N>"` for a new phase. If this chat is not on Sonnet, ask the owner to pick Sonnet in its model menu (not for a successor a handover launched: it already has its model). If `worker-list` shows a builder for the current unit still active, do not start another: wait for it (step 4).
3. Start the next unit from the handoff:
   1. Fill `.claude/briefs/builder.md` (unit ID, unit name, effort) into `<scratchpad>/brief-<unit id>.md`.
   2. Start it: `orca orchestration worker-start --agent claude --model <builder model> --effort <unit effort> --worktree new-top-level --repo <repo selector> --base-branch origin/main --name <unit id, lower case> --task-title "<unit id>: <unit name>" --spec-file <scratchpad>/brief-<unit id>.md --json`. Effort from "Work units", model and selectors from "Orca". If it fails, do not rerun it: read `failedStage` and follow the Orca guide's recovery reference.
      If the unit's branch already exists (an open PR with no in-progress block), start it on that branch: `recovery.md` "Resuming a branch".
   3. Keep the `dispatch_id` from the receipt: every message to the builder goes to it with `orca orchestration send --to dispatch:<id>`. After a compaction, `worker-list` shows it.
   4. Tell the owner which unit started, then end the turn.
   Never two builders at once.
4. When Orca wakes you with mail:
   - A question: if it names screenshots (`Screenshot: <absolute path>`), run `.claude/scripts/shot.sh <path> "<title>"` for each and write the line it prints as text in your reply, on its own line, before you call the picker: the visual shows only from reply text, never from the Bash output or the picker. The `visuals-gate.sh` hook blocks the picker until every printed line is in your reply. Orca shows these visuals on desktop and mobile: if the owner says they can't see them, write the lines again as reply text; never use Preview, an Artifact or a link instead. Then ask the owner with the picker: the question, the worker's options with its recommendation first and marked "(Recommended)". Send the answer with `orca orchestration reply --id <message_id> --body "<answer>"`. Never answer for the owner, except as "Unattended runs" says. A question a builder forwards from its Codex worker is handled the same way.
   - An `escalation` with a `stopReason` (the worker stopped without `worker_done`): if its last output (in the escalation) says it waits on its own job (one it started: a Codex worker, the reviewer, a background command or the watcher), do nothing: Orca sends this each time a worker ends a turn to wait, and the worker wakes on its own when the job ends. Otherwise read its last output with `worker-read --dispatch <id> --limit 40`. If it hit an API error or its turn limit, send it "continue" once; if it stops again, stop (step 7).
   - A question or `worker_done` from a Codex worker or reviewer whose starter builder has ended: forward it to the current builder with `send --to dispatch:<builder id>` (a question with its message ID; send the builder's answer back with `reply --id`).
   - Status: when the owner asks how the work is going, in any words ("status", "is it stuck?"), run `orca orchestration worker-list --json` and `worker-read --dispatch <id> --limit 20` for the active worker once, and answer in plain words: what it is doing, its last progress line and any running Codex worker. Investigate further only if nothing changed for 30 min or more.
5. When a builder's `worker_done` arrives, read the first word of its summary:
   - `DONE`: verify on `origin/main`: the PR is `MERGED`, the branch is deleted and the handoff names the next unit. Tell the owner "<unit> done" with the short list of what it changed. Release the builder (`worker-release --dispatch <id>`) and remove its workspace as `CLAUDE.md` "Standing owner rules" says (`orca worktree rm --worktree name:<unit id, lower case>`). Then read your own context with `.claude/scripts/context.sh` (limit in "Orca"). At 40% or more (`pct=40`; each wake after a builder run rewrites the whole cache), start nothing: tell the owner to open a new orchestrator chat on Sonnet at low effort and type "continue the phase", then end the turn; in an unattended run, hand over instead (`unattended.md` "Handover"). Otherwise start the next unit (step 3), unless the owner asked for one unit only.
   - `HANDOFF`: the unit is not finished. Start a fresh builder for it: `recovery.md` "HANDOFF and NEEDS_OPUS".
   - `NEEDS_OPUS`: start a fresh builder on Opus at `high`: `recovery.md` "HANDOFF and NEEDS_OPUS".
   - `PAUSED` or `STUCK`: stop (step 7).
6. Blockers: a problem outside the builder's own work (a failing or stuck check, CI or tooling, a quota or advisory, two PRs in conflict), or anything the orchestrator cannot clear in about 3 tool calls, goes to a debugger without asking: follow `recovery.md` "Blockers".
7. Stop and tell the owner when: a PR closed unmerged or is stuck, a worker stopped twice or ended `STUCK`, plan usage is at 95% or more on a 5-hour or weekly limit of Claude (`.claude/scripts/claude-usage.sh`) or Codex (`.claude/scripts/codex-usage.sh`), checked at every wake and before starting a worker; `unknown` is not a stop, and never run `codex exec` or any other call just to refresh the numbers; start nothing, tell the owner the reset time and to resume with "continue the phase"), the owner asked for one unit only and it merged, or the next step is planning or close-out (`.claude/orchestration/planning.md`). Never run planning or close-out yourself. In an unattended run, `unattended.md` "Stops" replaces this list.
8. After an auto-compaction, keep going from the files and Orca: the handoff, open PRs, `run-current` and `worker-list`. Mail already handled: `orca orchestration inbox --terminal run:<run_id> --limit 50`.

Also follow `.claude/orchestration/orchestrator.md` "Orchestrator".
