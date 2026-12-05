---
description: "Task list template: work units for the orchestrator, checklist tasks for Codex"
---

# Tasks: [FEATURE NAME]

**Input**: Design documents from `[FEATURE_DIR]` (plan.md, spec.md, research.md, data-model.md, contracts/)

**Tests**: Required. The constitution makes tests first non-negotiable: every story gets its test tasks before its implementation tasks.

<!--
  Replace every sample below; keep no placeholder.

  Two levels:
  - Work units: one pull request each, run by one builder, one at a time, in
    the order of the table. A unit groups checklist tasks (T###) and is sized
    for one red and one green Codex dispatch; a unit that would not fit is split.
  - Checklist tasks: the strict format `- [ ] T### [P?] [US#?] Description with file path`.
    The builder ticks its unit's tasks in its pull request.

  Effort per unit: `medium` by default. `high` is forced for a unit that touches
  an area on the project's forced-`high` list (the project profile's
  "Planning and close-out"). Any other unit gets `high` only when it matches
  the hard-task list in the `codex-dispatch` skill and cannot be split into
  medium jobs; write the reason after `high:`. Do not set a model.

  If the feature changes UI, the last unit is the frontend polish unit: it
  fixes every item in "Frontend polish backlog" plus the minor UI bugs found in
  a final visual check of the feature's pages.
-->

## Work units

Run in this order, one at a time, each merged before the next starts. Each unit: red dispatch (tests only), review, green dispatch, verify. `Effort` is the floor for the unit's Codex dispatches and the builder's effort.

| Unit | Tasks | Content | Depends on | Tests first | Effort |
|---|---|---|---|---|---|
| [PREFIX]-T1 | T001–T006 | [What the PR delivers, with the FR-/AC- IDs it covers] | — | [AC-, SEC- IDs, test tables] | medium |
| [PREFIX]-T2 | T007–T012 | [...] | [PREFIX]-T1 | [...] | high: [forced area or hard-task reason] |
| [PREFIX]-T3 | T013–T016 | Frontend polish: every "Frontend polish backlog" item, then a final visual check of [pages] | [PREFIX]-T2 | Visual baselines | medium |

## Setup

- [ ] T001 [Shared setup task with file path]

## Foundational

Blocks every story.

- [ ] T002 Write failing tests for [shared rule] in [test path]
- [ ] T003 [Shared implementation with file path]

## User Story 1 - [Title] (P1)

**Goal**: [What this story delivers] · **Independent test**: [How to verify it on its own]

### Tests first

- [ ] T004 [P] [US1] [Failing test for AC-/SEC- ID] in [test path]

### Implementation

- [ ] T005 [US1] [Implementation with file path]

## Polish

- [ ] T013 Fix every item in "Frontend polish backlog"
- [ ] T014 Final visual check of [pages] at the project's breakpoints and themes; fix the minor bugs found

## Frontend polish backlog

Minor UI bugs found while the units run that the current unit does not fix go here, one line each, with the date and where it shows. The frontend polish unit fixes them all.

- (empty)
