# Task flow: the PR step

Read at step 7 of `SKILL.md`, once the PR is open. Quoted section names are the profile's ("PR and merge" in `.claude/orchestration/pr.md`).

Right after opening the PR, start a background watcher (Bash `run_in_background`, capped at 2 h): `.claude/scripts/pr-watch.sh N <required checks>`, with the required check names from "PR and merge". It exits when the PR leaves `OPEN`, is a draft, a check fails, checks stay cancelled for 90 minutes, or for 3 polls while the PR is still open every check is passed or skipped and each required check is passed:

- `GREEN_NOT_MERGED`: retrigger as "PR and merge" says and restart the watcher. If it exits `GREEN_NOT_MERGED` again, merge by hand as "PR and merge" says, only after you confirm yourself that every required check passed on the head commit.
- `DRAFT`: if your work is pushed, `gh pr ready N` and restart the watcher.
- `REQUIRED_SKIPPED`, `STALLED_QUEUED` or `CHECKS_CANCELLED`: follow "PR and merge".
- `CHECKS_FAILED`: read the failed logs ("PR and merge"), send the fix to a fresh Codex worker with a brief, as in step 6, push, restart the watcher.
- `MERGED`: confirm the merge and the deleted branch, then end ("Reporting", `DONE`).
- `CLOSED`, or still `OPEN` after 2 h: say why; never delete an unmerged branch.

More work on an open PR (corrections, a Codex job, several commits): first `gh pr ready N --undo`. A draft PR runs no CI and automerge skips it. Commit and push as needed. When the work is done and pushed, wait until GitHub has the pushed head (`until [ "$(gh pr view N --json headRefOid -q .headRefOid)" = "$(git rev-parse HEAD)" ]; do sleep 3; done`), then `gh pr ready N`: CI and the other required checks run once on the final commit. Marking it ready before that runs CI on the old head and skips the new one. Then restart the watcher.
