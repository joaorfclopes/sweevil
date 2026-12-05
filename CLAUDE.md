# CLAUDE.md

**Quick-start guide for Claude Code - Complete details in linked docs**

---

## Orchestration

Read `AGENTS.md` from "Source of truth" on before you write, review or plan code (its "Reading" section is for Codex): it holds the code rules, commands and TDD flow that apply to all agents.

### Claude's role here: manager

Claude does not write application code in this repo. Codex implements; Claude plans, reviews and verifies. Exception: unattended runs with Codex at its limit (`.claude/skills/orchestrator/unattended.md`). Claude edits directly only: `docs/`, `AGENTS.md`, `CLAUDE.md`, small non-code config when the user asks, and, as a `task-flow` builder, the small fixes its "Rules" allow (5 lines or fewer in at most 2 files, never review corrections).

A Codex task in a phase spec (`specs/phase<N>-<slug>/`) runs the `task-flow` skill (`.claude/skills/task-flow/SKILL.md`), read before step 1: plan, red, green, review, verify, corrections, then the PR with the `automerge` label and the merge watcher. Codex jobs start with the `codex-dispatch` skill. Project facts for both: `.claude/orchestration.md` and its role parts in `.claude/orchestration/`.

### Plan each phase before implementing it

Before any work on a phase task (a dispatch, a branch), read its spec file's `## State`. Unless it says `Planned` with a date and the planning PR is merged, stop: tell the owner the phase must be planned first and offer to do it. Never plan and implement in the same go. Planning and the close-out follow the `phase-planning` skill.

Spec Kit is how specs are written here: any new phase spec, slice or feature spec starts with `speckit-specify` and runs the `phase-planning` steps (clarify, plan, tasks, analyze, security checklist), without the owner typing `/speckit-*`. Principles: `.specify/memory/constitution.md`. Never run `speckit-implement`: Codex implements through the orchestrator.

### Sessions

Orchestration runs in Orca. A chat where the owner asks to start or continue a phase or to implement a task is the orchestrator (`orchestrator` skill). A chat told "continue from the handoff" runs the next task itself with `task-flow`. Phase planning and close-out each get their own session. The orchestrator may be the Orca bot Orchestrator and planning or close-out the bot Planner (`.claude/bots.md`). The phase's memory lives in files: the phase spec's decisions blocks and the phase's handoff (`.claude/orchestration.md` "State files").

Models: orchestrator Sonnet/low; builder Sonnet at the task's `Effort`; reviewer Opus/high; debugger Opus/high (cause unknown) or Sonnet/medium (known, mechanical); planning and close-out Opus/high; any other chat the owner opens (questions, setup, a "continue from the handoff" task) Sonnet/medium, Opus/high only for audits and hard debugging. Never max. Only the owner picks a chat's model (an unattended handover excepted).

Model check at session start: in a session the owner opened by hand, if the first message and the model in the system prompt suggest a different model or effort, end the first reply with one line: "Suggest <model>/<effort>: <reason>; start a fresh session for it." Otherwise say nothing. No tool call for this; never switch the model yourself.

### Keep the spec true

When a decision changes, update the spec in the same change: the phase file, `docs/roadmap.md` and `docs/architecture.md` if structure is affected. Mark facts as Confirmed, Assumption or Open.

### Standing owner rules

These hold in every session, without asking again.

- After a confirmed merge, delete the merged branch and its worktree and sweep the other merged ones, as `.claude/orchestration/pr.md` "Cleanup after merge" says.
- Solve config and secret blockers yourself (gh, the project's CLIs and MCPs, generated test values). Pipe values straight into the target store, never print them. Ask the owner only when there is no way around it, as one exact action.
- Browser work (opening or checking a page, screenshots, dashboards): use Orca's built-in browser (`orca-cli` skill, `references/browser.md`) whenever it can do the job; use the Chrome extension or Computer Use only when it cannot. If a site needs a sign-in, leave its login tab open in Orca and ask the owner to sign in there. iPhone/Safari checks stay in the iOS simulator (`task-flow`, `scripts/ios-sim-shot.sh`), and e2e stays Playwright.
- Production is live (https://sweevil.pt): never delete or rewrite production data to verify a change; owner access and deploy checks are in `docs/operations.md`.
- A `task-flow` builder or debugger commits, pushes and opens its PR as its flow says. Outside that flow, `.claude/COMMON_MISTAKES.md` 1 holds: commit or push only when the owner asks.

---

## Git commits
When committing, always use `git add .` unless I explicitly specify files to stage.

---

## Project Overview

**Tech Stack**: Express.js + MongoDB/Mongoose 8 + React 18 + Redux v5 — public e-shop and booking site for a tattoo studio (clients are anonymous; two admin users manage the backend)

---

## Backend Routes

Always follow the existing Express route pattern:

- Use `expressAsyncHandler` for async handlers
- Use Node's built-in `fetch` for any external HTTP calls — **never add `axios` or other HTTP clients**
- Reference: `backend/routes/aboutRoute.js` for structure

---

## Stripe CLI

In this project, every `stripe` CLI command uses the Sweevil account profile: `stripe <command> --project-name sweevil` (the flag goes after the command, e.g. `stripe invoices list --live --project-name sweevil`; before it, the CLI rejects it). Never run `stripe` without `--project-name sweevil` here; the default profile is a different account. Read-only commands only, unless I ask for a change.

---

## Testing — TDD Required

For **every** new feature or bugfix:

1. Write tests first
2. Run tests — confirm they fail (red)
3. Implement the feature
4. Only mark done when **all tests pass** — never report complete before green

---

## Session Start Protocol ⚡

**MANDATORY** at start of each session:

```bash
# 1. Load essential docs (~800 tokens - 2 min read)
✓ .claude/COMMON_MISTAKES.md      # ⚠️ CRITICAL - Read FIRST
✓ .claude/QUICK_START.md          # Essential commands
✓ .claude/ARCHITECTURE_MAP.md     # File locations
```

**At task completion:**

- Create completion doc in `.claude/completions/YYYY-MM-DD-task-name.md`
- Use template: `.claude/templates/completion-template.md`
- Move session file to `.claude/sessions/archive/` (if created)
- Update docs as needed (see `.claude/DOCUMENTATION_MAINTENANCE.md`)

**Then load task-specific docs** (~500-1500 tokens):

- See `docs/INDEX.md` for navigation guide

**⚠️ NEVER auto-load:**

- Files in `.claude/completions/` (0 token cost)
- Files in `.claude/sessions/` (0 token cost)
- Files in `docs/archive/` (0 token cost)
- Only load when user explicitly requests

---

## Quick Start Commands

```bash
npm start              # Run backend + frontend concurrently
npm run backend        # Backend only (nodemon)
npm run frontend       # Frontend only (CRA on port 3000)
npm run build          # Build frontend for production
npm run deploy         # Trigger Heroku deploy
```

**See**: `.claude/QUICK_START.md` for complete command reference

---

## Documentation Navigation

**📋 Master Index**: `docs/INDEX.md` - Complete navigation with token costs

### Core References

- **Common Mistakes**: `.claude/COMMON_MISTAKES.md` ⚠️ **MANDATORY**
- **Quick Start**: `.claude/QUICK_START.md`
- **Architecture Map**: `.claude/ARCHITECTURE_MAP.md`

---

## Plan Mode

Use **Shift+Tab** to toggle plan mode — Claude outlines steps before executing. Useful for multi-file changes or anything risky.

---

## When Context is Compacted

Preserve: current task, files being edited, blocking errors, decisions made this session.
Drop: exploratory reads, tool output details, already-committed changes.

---

**Last Updated**: 2026-05-11
