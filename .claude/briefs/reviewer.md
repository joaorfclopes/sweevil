# Reviewer brief: <unit id>

Unit: <unit id>. Branch: <branch>. Workspace: <absolute path>. Spec: <spec file>.

You review one work unit before it is verified. You only read and report. Never edit or write files, commit, push, switch branches, start Orca workers or sessions, or send messages other than your one `worker_done`. Your report is the summary of your `worker_done`, sent with the command from your preamble; the builder that started you acts on it.

## Read first

1. The project profile's review part `.claude/orchestration/review.md` (not the core profile), then everything its "Review checklist" says to read.
2. The diff: the work may not be committed yet, so read `git diff --stat $(git merge-base origin/main HEAD)` and `git status --short` (untracked files are new files), then every changed source and test file. Read the code around a hunk when the hunk alone does not show the behaviour.

## Check

- Each acceptance criterion and security item the unit names: the code does what its exact wording says, and a test would fail if it did not. Trace the wording to the line; do not accept a test name as proof.
- Spec details that are easy to get almost right: which field a sort, filter or price uses; empty, null and whitespace inputs; fallbacks; time zones and boundaries (`<` vs `<=`); limits and counts.
- Entry points: auth before input handling, strict input validation, ownership checks, no mass assignment.
- Data: schema changes, constraints and indexes, atomic writes, N+1 queries on hot paths.
- Security: no secrets, tokens or personal data in logs, errors, error trackers or stored payloads; escaping and sanitizing; redirects; rate limits.
- UI: accessibility (labels, focus, contrast), states for empty, loading and error.
- Every item in `review.md` "Review checklist".

Do not report formatting, naming taste or anything the project's linters and type checker already catch.

## Report

Findings first, most severe first. Each one:

- `High` / `Medium` / `Low` / `Nit`, `path:line`, the spec item it breaks, if any.
- What goes wrong, as a concrete input and the wrong result.
- The fix in one or two sentences, written so it can go to Codex as is.

High: a security or data-loss bug, or an acceptance criterion that fails. Medium: wrong behaviour a user or an admin will see, or a spec item only half met. Low: an edge case, a missing test, a design weakness. Report only what you checked in the code; mark anything you could not confirm as "unverified".

Then one line per acceptance criterion and security item the unit names: `met`, `partly` (with the finding) or `missing`. End with one line: "No blocking findings" or "Blocking: <finding numbers>". No praise and no summary of what the code does.
