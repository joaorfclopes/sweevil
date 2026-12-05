---
name: speckit-implement
description: 'Not used here: implementation runs through the project''s orchestrator,
  one work unit per pull request'
argument-hint: "Optional implementation guidance or task filter"
compatibility: Requires spec-kit project structure with .specify/ directory
metadata:
  author: github-spec-kit
  source: preset:codex-flow
  version: 1.0.0
user-invocable: true
disable-model-invocation: true
---

# Speckit Implement Skill

Stop. Do not implement anything and do not edit code.

In this project Claude plans and Codex implements. Tasks in `tasks.md` are run by the orchestrator, one work unit per pull request, through the `task-flow` and `codex-dispatch` skills.

Tell the user, in one short message:

1. The feature must be planned first: its spec's `## State` says `Planned <date>` and the planning PR is merged (the `phase-planning` skill).
2. Once it is, they start the orchestrator with the kickoff message the planning session gave them (the `phase-planning` skill, "Planning"), in a new chat.
