#!/usr/bin/env bash
# Prints this Claude session's context use from its own transcript:
#   tokens=<n> pct=<percent of the limit> compactions=<n>
lim=${1:-200000}
id=${CLAUDE_CODE_SESSION_ID:?CLAUDE_CODE_SESSION_ID is not set}
f=$(ls -t ~/.claude/projects/*/"$id".jsonl 2>/dev/null | head -1)
[ -n "$f" ] || { echo "no transcript for session $id" >&2; exit 1; }
t=$(jq -r 'select(.type=="assistant" and (.isSidechain|not)) | .message.usage | select(.) | (.input_tokens + .cache_read_input_tokens + .cache_creation_input_tokens)' "$f" | tail -1)
t=${t:-0}
n=$(jq -r 'select(.type=="system" and .subtype=="compact_boundary" and (.isSidechain|not)) | 1' "$f" | wc -l | tr -d ' ')
echo "tokens=$t pct=$((t * 100 / lim)) compactions=$n"
