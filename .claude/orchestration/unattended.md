# Orchestration profile: sweevil: Provider fallback

Read only in unattended runs (`.claude/skills/orchestrator/unattended.md`).

## Provider fallback

Unattended runs only (`.claude/skills/orchestrator/unattended.md`).

- Codex to Claude: `gpt-6-luna`, `gpt-6.1-terra` (`medium`) and `gpt-6.1-sol` become `claude-sonnet-5-5` at the same effort; `gpt-6-astra`/`high` becomes `claude-opus-5-5`/`high`. Claude to Codex: `claude-sonnet-5-5` becomes `gpt-6.1-sol` at the same effort, `claude-opus-5-5` becomes `gpt-6-astra`. Strongest: `claude-opus-5-5`, `gpt-6-astra`, both `high`.
- Successor: `orca agent launch --worktree path:<main checkout> --effort low --json --prompt "<prompt>"` plus `--agent claude --surface chat --model claude-sonnet-5-5`, or `--agent codex --model gpt-6.1-sol` with the prompt starting "Read .claude/skills/orchestrator/SKILL.md, its unattended.md and .claude/orchestration.md and .claude/orchestration/unattended.md, then act as the orchestrator they describe."
- `run-use` from a new chat unbinds the old one. Assumption, untested: a Codex chat can orchestrate from these files and Orca wakes it with worker mail.
