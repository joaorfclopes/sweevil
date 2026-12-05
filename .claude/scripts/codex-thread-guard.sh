#!/usr/bin/env bash
# PreToolUse hook for Bash: blocks `orca orchestration send` once the session's latest
# Codex thread has reached the turn limit: its `worker-start --agent codex` plus each send
# after it. Orca gives every follow-up a new dispatch id, so the thread is counted from
# the latest Codex start. The next job goes to a fresh Codex worker with a brief
# (codex-dispatch step 4).
# Args: [turn limit, default 5]
input=$(cat)
cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // empty')
printf '%s' "$cmd" | grep -q 'orchestration send' || exit 0
printf '%s' "$cmd" | grep -q -- '--type worker_done' && exit 0
printf '%s' "$cmd" | grep -q 'dispatch:ctx_' || exit 0
transcript=$(printf '%s' "$input" | jq -r '.transcript_path // empty')
[ -f "$transcript" ] || exit 0
turns=$(python3 -I - "$transcript" <<'PY'
import json, re, sys
path = sys.argv[1]
uses, results = [], {}
with open(path, errors="ignore") as fh:
    for line in fh:
        try:
            d = json.loads(line)
        except ValueError:
            continue
        content = (d.get("message") or {}).get("content")
        if not isinstance(content, list):
            continue
        for c in content:
            if not isinstance(c, dict):
                continue
            if c.get("type") == "tool_use" and c.get("name") == "Bash":
                uses.append((c["id"], (c.get("input") or {}).get("command", "")))
            elif c.get("type") == "tool_result":
                results[c.get("tool_use_id")] = bool(c.get("is_error"))
turns = 0
for uid, cmd in uses:
    if results.get(uid, True):
        continue
    if "worker-start" in cmd and re.search(r"--agent\s+codex", cmd):
        turns = 1
    elif turns and "orchestration send" in cmd and "dispatch:ctx_" in cmd and "--type worker_done" not in cmd:
        turns += 1
print(turns)
PY
)
lim=${1:-5}
[ "${turns:-0}" -ge "$lim" ] || exit 0
msg="codex thread guard: your latest Codex thread already has $turns turns (its start plus each send since; limit $lim). Every send re-reads the whole thread. Start a fresh Codex worker with a brief instead: branch, git diff --stat, what to fix, failing lines quoted exactly (codex-dispatch step 4)."
jq -n --arg m "$msg" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:$m}}'
