#!/usr/bin/env bash
# PostToolUse hook: once this session has compacted twice and its context reaches
# the hand-off threshold again, reminds the agent to save state and hand off, once
# per 5-point step above it.
# Args: [limit tokens, default 200000] [threshold percent, default 70]
# [compactions before the first reminder, default 2]
lim=${1:-200000}
thr=${2:-70}
min=${3:-2}
input=$(cat)
transcript=$(jq -r '.transcript_path // empty' <<<"$input")
[ -f "$transcript" ] || exit 0
state="${TMPDIR:-/tmp}/context-guard-$(jq -r '.session_id // "none"' <<<"$input")"
t=$(tail -c 2000000 "$transcript" | jq -R -r 'fromjson? | if .type=="system" and .subtype=="compact_boundary" then 0 else (select(.type=="assistant" and (.isSidechain|not)) | .message.usage | select(.) | (.input_tokens + .cache_read_input_tokens + .cache_creation_input_tokens)) end' 2>/dev/null | tail -1)
[ -n "$t" ] || exit 0
pct=$((t * 100 / lim))
# reset the step but keep the file: auto-compact can land before the handoff is finished
[ "$pct" -ge "$thr" ] || { [ ! -f "$state" ] || echo 0 >"$state"; exit 0; }
# until then auto-compact alone keeps the session going
n=$(grep '"subtype":"compact_boundary"' "$transcript" | jq -R -r 'fromjson? | select(.type=="system" and .subtype=="compact_boundary" and (.isSidechain|not)) | 1' 2>/dev/null | wc -l)
[ "$n" -ge "$min" ] || exit 0
step=$((pct / 5 * 5))
[ "$step" -gt "$(cat "$state" 2>/dev/null || echo 0)" ] || exit 0
echo "$step" >"$state"
msg="Context at ${pct}% (${t} of ${lim} tokens, hand-off threshold ${thr}%). Every call re-reads it. Start no new step: save state and hand off as your flow says (task-flow \"Context handoff\": HANDOFF; orchestrator step 5: tell the owner to open a new chat). In a chat with no flow, unless the owner already said to keep going: finish the current step, write a handoff file (goal, decisions, state, next step, files to read) to your scratchpad and end with one line for the owner: \"continue from <absolute path>\" in a fresh chat."
jq -n --arg m "$msg" '{hookSpecificOutput:{hookEventName:"PostToolUse",additionalContext:$m}}'
