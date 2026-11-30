---
name: codex-dispatch
description: 'Use before dispatching any code change to Codex (global CLAUDE.md "Implementation"): the exact Orca `worker-start` command for a Codex worker, effort choice, model and escalation, follow-ups with `send`, review.'
---

# Dispatching implementation to Codex

Codex runs as an Orca worker, visible in Orca and on the phone. Never run the `codex` CLI yourself (`codex exec`). Load the Orca guide with `orca skills get orchestration` (`$ORCA_CLI_COMMAND` instead of `orca` when it is set) only when a command fails or you need one not spelled out here.

If you are an Orca worker yourself (your prompt has a preamble with Task and Dispatch IDs), add `--from <your Orca session ID>` to every `worker-start`, `send` and `reply` below, so the Codex worker reports to you. Starting it is part of your task even though the preamble says "no helper workers unless the task asks": your brief asks.

1. Plan it yourself: read the relevant code and decide the approach. Do not edit code files yourself.
2. Write the brief to `<scratchpad>/codex-<job>.md`: the task and your plan, with file paths, what Codex may edit, what it must read (exact paths with line ranges or headings, so it does not explore; name a doc section, never a whole doc), the test or command that proves it is done, and "Run only the test file or spec you are fixing and keep only the tail of the output (e.g. `| tail -40`)." End every brief with: "If this turns out harder than planned, stop and report `NEEDS_HIGH_EFFORT: <reason>` as the first line of your `worker_done` summary."
3. Dispatch it in your own workspace, then end the turn; Orca wakes you with its questions and its `worker_done`:
   `orca orchestration worker-start --agent codex --model gpt-6.1-sol --effort medium --worktree current --task-title "<2-5 word label, most specific words first>" --spec-file <scratchpad>/codex-<job>.md --json`
   Keep the `dispatch_id` from the receipt. If the start fails, do not rerun it: read `failedStage` and follow the Orca guide's recovery reference.
   Effort: before dispatching, judge whether the task is hard: concurrency or async races, auth/security/crypto, migrations of existing data, non-trivial algorithms or performance work, a bug whose cause you have not pinned down, a change spanning many files or layers, or a re-dispatch after Codex got it wrong.
   - Set effort: if the project's spec sets an effort for the task (for example an `Effort` column in its task table), every dispatch of that task, red and green, starts at that effort. You may raise it, never lower it.
   - Hard and splittable: split it into simpler jobs, each with its own files, plan and check (tests, build, or a command), and keep `medium` on each, or the set effort when it is higher. Dispatch dependent jobs one after another, reviewing each before the next.
   - Hard and not splittable (or the cause is still unknown): `--effort high`.
   - `NEEDS_HIGH_EFFORT` in a `worker_done` summary: effort cannot change on `send`, so start a fresh Codex worker at `--effort high` with a brief (the task, the plan, what the first worker did, `git diff --stat`).
   Model: `gpt-6.1-sol` by default (red and green dispatches, normal and hard tasks), always passed with `--model` so the job does not depend on the global Codex config. Two cheaper tiers, only when the task's set effort is `medium` and nothing in the hard-task list applies:
   - Mechanical bulk work (renames, i18n strings, config across many files) with no design choice: `--model gpt-6-luna --effort medium`.
   - Routine, well-specified work in one area that follows an existing pattern, with a clear check (a small route or form wired like its neighbours, a component built from existing design-system parts, test-only changes): `--model gpt-6.1-terra --effort medium`. If Terra gets it wrong or reports `NEEDS_HIGH_EFFORT`, start a fresh worker on `gpt-6.1-sol` instead of raising Terra's effort.
   - Escalation: if Codex at `high` still gets it wrong, or says `NEEDS_HIGH_EFFORT` again after the high-effort worker, start a fresh worker with `--model gpt-6-astra --effort high`, giving it the task, the plan and what went wrong.
   - Never `xhigh`.
   Codex out: if your brief says "Unattended run.", follow `.claude/skills/orchestrator/unattended.md` "Workers".
   Concurrent jobs: one worker each, with its own brief file. Two jobs that touch the same files never run at once in one workspace.
   Questions: a Codex worker asks with `orca orchestration ask`, which wakes you. Answer from the task and the spec with `orca orchestration reply --id <message_id> --body "<answer>"`; an owner decision goes up to your coordinator first (your flow's "Reporting").
4. When its `worker_done` arrives, read the summary, then `git diff --stat` first and only the hunks that matter, not the full diff. Run the tests, and report.
   If something is wrong, send the corrections to Codex instead of fixing it yourself.
   Every `send` re-reads the whole thread, so long threads cost the most. Send a short follow-up to the same worker in a thread with fewer than 5 turns (e.g. green after red):
   `orca orchestration send --to dispatch:<dispatch_id> --subject "<topic>" --body "<follow-up>"`
   A finished worker gets it as a follow-up task and reports with `worker_done` again. Start a fresh worker with a brief (branch, `git diff --stat`, what to fix, failing lines quoted exactly) for review corrections, CI fixes, a thread at 5 turns (the start plus each send; the `codex-thread-guard.sh` hook blocks that send where the project sets it up), a different effort, or a new file or goal. Tell Codex to run only the test it is fixing and keep only the tail of the output.
