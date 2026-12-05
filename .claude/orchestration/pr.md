# Orchestration profile: sweevil: Verify and PR

Read by builders and debuggers ("Verify", "PR and merge"), and by any session after a merge ("Cleanup after merge").

## Verify

- `npm test && npm --prefix frontend test && npm --prefix frontend run build` (backend Jest with in-memory MongoDB, frontend Vitest, Vite build: the one command that must be green).
- User-facing tasks: there is no e2e suite. Run `npm start` and check the page in Orca's built-in browser (http://localhost:3000), in English and Portuguese, desktop and phone width.
- Look at the UI in the browser for visual tasks (Orca's built-in browser, `CLAUDE.md` "Standing owner rules").
- New or changed endpoints carry their `@swagger` JSDoc block (`.claude/COMMON_MISTAKES.md` 6). New MUI overlays pass the scroll-lock check (`.claude/COMMON_MISTAKES.md` 8).

## PR and merge

- Commits: Conventional Commits on the task's feature branch (`feat(<scope>): ...`).
- Open the PR with the `automerge` label. The project's automerge workflow (`automerge.yml`) merges it on green and then dispatches `deploy.yml` (a merge by `GITHUB_TOKEN` does not trigger the push deploy).
- Required checks: `check` (from `ci.yml`). The watcher runs as `.claude/scripts/pr-watch.sh N check`.
- Checks: read them with the keyring login (`env -u GITHUB_TOKEN gh ...`) when the `GITHUB_TOKEN` PAT cannot read checks. `.claude/scripts/pr-watch.sh` already does this.
- Retrigger (`GREEN_NOT_MERGED`): the automerge workflow runs only when a workflow or check finishes and can skip a PR still settling. Run `gh workflow run automerge.yml`.
- Merge by hand (second `GREEN_NOT_MERGED`, every required check green, PR mergeable, the owner has not said to hold it): first confirm each required check is `success` on the head commit, `env -u GITHUB_TOKEN gh api "repos/joaorfclopes/sweevil/commits/<head sha>/check-runs?filter=latest&per_page=100" --jq '.check_runs[]|"\(.name) \(.conclusion)"'`, then `gh pr merge N --merge --delete-branch --match-head-commit <head sha>` (a merge with your own login triggers the push deploy). Merge commits, not squash, if a deploy or release gate reads the merge commit. Skipped or cancelled CI is not green: never merge it by hand.
- `REQUIRED_SKIPPED`: CI did not run on the head commit. Usually `gh pr ready` ran before GitHub registered the push: the ready event ran CI on the old head and the push's own run saw a draft and skipped. Re-run it with `git commit --allow-empty -m "ci: rerun checks"` then `git push`.
- `STALLED_QUEUED`: the runner is not picking up jobs. Runners are GitHub-hosted: check https://www.githubstatus.com, then restart the watcher.
- `CHECKS_CANCELLED`: checks stayed cancelled for 90 minutes with no new run. Cancelled is never green. There is no runner queue here, so `env -u GITHUB_TOKEN gh run rerun <run>` and restart the watcher.
- `PR_WATCH_WAKE` (optional, set in `.claude/settings.json` `env`): a command the watcher runs while it sees pending checks, for a runner that sleeps until woken. Leave it out for GitHub-hosted runners.
- Failed logs (`CHECKS_FAILED`): `env -u GITHUB_TOKEN gh run view <run> --log-failed`.
- Report on merge: "<task> done" and what it changed in the product (user-visible features, pages, behaviour, security and admin changes), not only "PR #N merged".

## Cleanup after merge

A standing owner rule (`CLAUDE.md`), in every session:

- After a confirmed merge, delete the merged branch (local and remote) and its worktree: `orca worktree rm --worktree <selector>` for an Orca workspace (release its worker first with `orca orchestration worker-release`), `git -C <main checkout> worktree remove <path>` for a plain git worktree. Keep them if the owner says so, the branch is `main`, another open PR is based on it, or the worktree has uncommitted changes (then ask). Never remove a worktree another session is using.
- Then sweep the rest: remove every other worktree and local branch whose PR is merged, with the same exceptions; relink any worktree whose installed dependencies point into one you remove (none needed: each workspace runs its own `npm install`).
