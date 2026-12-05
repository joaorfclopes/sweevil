#!/usr/bin/env bash
# PostToolUse hook (Edit|Write): logs every instruction file a session edits and,
# on the first one, asks the session to run the instruction-token-audit change check.
input=$(cat)
f=$(jq -r '.tool_input.file_path // empty' <<<"$input")
case "$f" in
  */node_modules/*|*/.claude/plans/*) exit 0 ;;
  */CLAUDE.md|*/CLAUDE.local.md|*/AGENTS.md|*/.claude/*.md|*/.claude/settings*.json|*/.claude/scripts/*.sh) ;;
  *) exit 0 ;;
esac
list="${TMPDIR:-/tmp}/instruction-change-$(jq -r '.session_id // "none"' <<<"$input")"
first=1; [ -f "$list" ] && first=0
grep -qxF "$f" "$list" 2>/dev/null || echo "$f" >>"$list"
[ "$first" = 1 ] || exit 0
msg="Instruction file edited: $f (every edited one is listed in $list). When your instruction edits are done, before committing: start a background subagent (Agent, run_in_background, model sonnet) that follows .claude/skills/instruction-token-audit/change-check.md on that list, passing what changed in files outside the repo. Bring each fix it proposes to the owner with AskUserQuestion and apply only the approved ones. Skip if this session is that check or the full audit."
jq -n --arg m "$msg" '{hookSpecificOutput:{hookEventName:"PostToolUse",additionalContext:$m}}'
