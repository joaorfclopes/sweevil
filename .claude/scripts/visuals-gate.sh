#!/usr/bin/env bash
# PreToolUse hook for AskUserQuestion: blocks the picker until every visual line
# shot.sh printed has been written as text in a reply, so the owner sees the shots.
pending=${ORCA_CHAT_SCRATCH_DIR:-/nonexistent}/.pending-visuals
[ -s "$pending" ] || exit 0
transcript=$(jq -r '.transcript_path // empty')
missing=$(while IFS= read -r line; do
  file=$(printf '%s' "$line" | sed -E 's/.*file="([^"]+)".*/\1/')
  [ -f "$transcript" ] && jq -r 'select(.type=="assistant") | .message.content[]? | select(.type=="text") | .text' "$transcript" 2>/dev/null | grep -qF "$file" || printf '%s\n' "$line"
done < "$pending")
[ -z "$missing" ] && { rm -f "$pending"; exit 0; }
printf '%s\n' "$missing" > "$pending"
printf 'Screenshots not shown yet. Write these lines as text in your reply, each on its own line, then call AskUserQuestion again:\n%s\n' "$missing" >&2
exit 2
