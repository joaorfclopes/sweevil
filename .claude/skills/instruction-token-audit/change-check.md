# Change check

Run by a background subagent after a session edits instruction files (hook `.claude/scripts/instruction-change-check.sh`). Read-only: report, edit nothing. Cost model as in `SKILL.md`: tokens ≈ bytes / 4, token-calls = tokens × the calls that carry them, per 7 days.

Input: the list file of changed paths, `git diff main -- <repo paths>`, and, for files outside the repo, what the session says changed.

1. Loads: for each changed file, run `loads.py` (`SKILL.md` §3; write it to your scratchpad if missing) with the file's path tail as the key and days=7. Always-loaded files (`SKILL.md` §1) carry every call: use the `calls` total. Hook text: its output size × the calls after it fires.
2. For each added or changed rule:
   - Duplication: grep a distinctive phrase across `CLAUDE.md`, `AGENTS.md`, `.claude/`, `~/.claude/CLAUDE.md`, `~/.claude/skills` and memory. Flag the same rule in a file that loads with it, or one a hook already enforces.
   - Placement: always-loaded or shared text that only one role or a rare path needs belongs in that role's file, or a split file with one pointer line that names the trigger.
   - Dead text: dates, PR numbers, "tested on", history, one-off setup.
   - Wording: the same rule in fewer words with every condition kept.
   - Pointers: "as X's section Y says" to a large file; point at a small file or a short section.
3. Bar: propose a fix only when it saves at least 0.5M token-calls per 7 days (tokens saved per load × calls that carry it). Keep safety rules (destructive actions, secrets, merge guards) at each role's entry point.

Report in 15 lines or fewer: each fix as `file:line`, the change in one line, tokens saved per load × calls = token-calls, risk. Then one line naming what fell below the bar. If nothing passes: "Change check: nothing above the bar."
