# Unattended runs

Read only in an unattended run. The orchestrator follows all of it. A worker whose brief says "Unattended run." follows "Workers". Model map and launch commands: `.claude/orchestration/unattended.md` "Provider fallback".

## Mode

The owner turns it on for one run by saying "unattended" when starting or continuing it ("fire phase 4 unattended", "continue the phase unattended"). It lasts until the run stops or the owner says to ask again. The gate in "Work units" applies as always: only a planned phase runs.

Put "Unattended run." in every brief. Every successor a handover launches gets "unattended" in its prompt. A chat the owner opens keeps the mode only when the owner says it again, so put "unattended" in any resume phrase you give. After an auto-compaction, keep the mode the summary records; if it does not say, ask the owner.

## Questions

Answer a worker's question yourself with its recommended option: `orca orchestration reply --id <message_id> --body "Auto-decided (unattended): <option>. Record it in the unit's decisions block as auto-decided."`. Tell the owner in one line, "Auto-picked <option> for <unit>: <question>", with any screenshot lines step 4 asks for.

Still ask the owner (step 4), and start nothing else until the answer, when:

- the question has no recommendation;
- the answer is a destructive action the owner's rules say to confirm (force push, hard reset, deleting data or records, removing packages);
- the answer changes the phase's planned scope, a unit's acceptance criteria or the task table;
- the answer spends money (a paid service, plan or purchase);
- the question is on the "Orchestrator" list of owner-only decisions in `.claude/orchestration/orchestrator.md`.

## Stops

Step 7 shrinks to: Claude and Codex both out ("Provider fallback"), or the run's work is done (the owner asked for one unit and it merged, or the next step is in "Planning and close-out"). Every other step 7 stop goes to the stuck-work ladder.

Stuck work: a builder ends `STUCK`, a worker stops twice, a PR is stuck, or a debugger ends `DEBUG_STUCK` or stops twice. Climb one rung per failure, and tell the owner each rung in one line:

1. A debugger on the strongest model at `high` (step 6), unless one just failed.
2. A fresh builder for the unit on its branch, on the strongest model at `high`, its brief carrying "Stuck-work rung 2: <what the debugger found>."
3. The same as rung 2 on the other provider's strongest model.

While one provider is out, every rung uses the other. If rung 3 fails too, ask the owner (step 4) with what each rung tried, and wait. A PR closed unmerged also waits for the owner: someone closed it on purpose.

## Provider fallback

A provider is out when a 5-hour or weekly limit is at 95% or more (step 7 says when to check; `unknown` is not out). While one is out, its work goes to the other with the map in `.claude/orchestration/unattended.md`:

- Codex out: add "Codex is out." to every new brief and `send` it to the running builder.
- Claude out: hand over to a Codex orchestrator at once ("Handover"). Claude workers end `PAUSED`; restart each unit on its branch as a Codex builder, its brief carrying "Codex builder.".
- The out provider back under 95%: a Codex orchestrator hands over to a Claude one; new workers get their normal models.
- Both out: stop (step 7) and give the earlier reset time.

## Handover

At step 5's hand-off point (40% context) or the `context-guard.sh` reminder, and when Claude is out, launch a successor instead of asking the owner for a fresh chat:

1. Start nothing new. Answer any mail already waiting.
2. Launch it with the successor command in `.claude/orchestration/unattended.md` for the provider that has room. Prompt: "continue the phase unattended. You take over Run <run_id> from the previous orchestrator, handover <n>." `<n>` counts handovers since the last unit merged, from 1.
3. Tell the owner in one line, "Handed over to a <provider> orchestrator (handover <n>).", and end the turn.

The successor binds the Run with `run-use --id <run_id>`, which unbinds the old chat, so later mail reaches only the successor. If Orca still wakes the old chat, it replies "Handed over." and does nothing else. Runaway guard: when `<n>` would be 4, launch nothing; tell the owner and wait.

A Codex orchestrator reads the skill, this file and the profile (with `.claude/orchestration/orchestrator.md` and `.claude/orchestration/unattended.md`) as plain files. It has no `AskUserQuestion` and no `context.sh`: it asks the owner in plain text in its own tab, and after its own compaction it continues as step 8 says.

## Workers

- Usage (`task-flow` "Plan usage"): pause only when your own provider is out. A Claude builder with only Codex out keeps going.
- Codex out (your brief says "Codex is out.", or `.claude/scripts/codex-usage.sh` shows 95% or more, and Claude has room): start each Codex job's brief as a Claude worker instead, `--agent claude` with the model and effort the map in `.claude/orchestration/unattended.md` gives for the Codex model and effort `codex-dispatch` picks. It reports with `worker_done`; review it the same way. When Codex is back under 95%, the next job goes to Codex again.
- "Codex builder.": implement red, green and corrections yourself instead of dispatching them; start a fresh Codex worker for the review.
- "Stuck-work rung <n>: ...": start from what the earlier rungs found.
