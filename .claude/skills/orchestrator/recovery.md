# Orchestrator recovery

Read when `SKILL.md` step 3.2, 5 or 6 points here: a unit resumes on an existing branch, a builder ends `HANDOFF` or `NEEDS_OPUS`, or a blocker needs a debugger.

## Resuming a branch (step 3.2)

If the unit's branch already exists (an open PR with no in-progress block), start it the same way with `--base-branch origin/<branch>` and add to the brief: "Resume branch <branch>: `git switch <branch>` before any work." If `git worktree list` shows that branch checked out in the main checkout, first run `git -C <main checkout> switch main` when its `git status --short` is empty; otherwise ask the owner.
Never place a worker in the main checkout: `--worktree branch:<branch>` picks whatever checkout holds the branch, so use it only when `orca worktree list` shows the branch in an Orca workspace.

## HANDOFF and NEEDS_OPUS (step 5)

- `HANDOFF`: the unit is not finished. Release the builder and start a fresh one for the same unit in the old builder's workspace (`--worktree branch:<branch>` instead of the creation flags, placed as "Resuming a branch" says); it resumes from the in-progress block. A Codex worker or reviewer the old builder left running now mails you: forward it (step 4). Tell the owner in one line.
- `NEEDS_OPUS`: start a fresh builder for the same unit, on its branch as for `HANDOFF`, with the Opus model at `high` and the reason added to the brief. Tell the owner in one line. The next unit starts on Sonnet again.

## Blockers (step 6)

1. Pick the model and effort ("Orca"): Opus/`high` when the cause is unknown or the fix touches security, CI or more than one PR; Sonnet/`medium` when the cause is known and the fix is mechanical.
2. Fill `.claude/briefs/debugger.md` (the blocker in a few words, the PR or branch, the failing lines quoted exactly, what was tried) and start it with `worker-start --agent claude`, the picked `--model` and `--effort`, and `--task-title "Debug: <blocker>"`: on the PR's workspace (`--worktree branch:<branch>`, placed as "Resuming a branch" says), or in a new one for a fix that needs its own PR (`--worktree new-top-level --repo <repo selector> --base-branch origin/main --name debug-<few words>`). If a builder works on the same PR, tell it with `send` to stay idle until you message it.
3. Tell the owner in one line which blocker went to which model and effort.

Relay its questions as in step 4. On `DEBUG_HANDOFF`, release the debugger and start a fresh one with the same model, effort and workspace, its brief's "Tried so far" filled from the summary. On `DEBUG_DONE`, send the waiting builder its next step from the summary, then release the debugger and remove its own workspace once its PR merged. On `DEBUG_STUCK` or a second stop, stop (step 7). One debugger at a time.
