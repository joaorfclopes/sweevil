#!/usr/bin/env bash
# Outputs: MERGED, CLOSED, DRAFT, CHECKS_FAILED, CHECKS_CANCELLED, REQUIRED_SKIPPED, STALLED_QUEUED, GREEN_NOT_MERGED, OPEN
# Environment: PR_WATCH_POLL, PR_WATCH_STALL, PR_WATCH_CANCEL, PR_WATCH_WAKE
n=${1:?usage: pr-watch.sh <PR number> [required check name...]}
shift
req=$(printf '%s\n' "$@" | jq -R . | jq -sc 'map(select(length > 0))')
g=0
skip_count=0
previous_skipped=
s=OPEN
queued_since=
cancelled_since=
for i in $(seq 120); do
  if ! read -r s d < <(gh pr view "$n" --json state,isDraft --jq '"\(.state) \(.isDraft)"' 2>/dev/null) || [ -z "$s" ]; then
    s=OPEN
    sleep "${PR_WATCH_POLL:-60}"
    continue
  fi
  [ "$s" != OPEN ] && break
  [ "$d" = true ] && { s=DRAFT; break; }
  b=$(env -u GITHUB_TOKEN gh pr checks "$n" --json name,bucket,state 2>/dev/null)
  jq -e 'type == "array"' >/dev/null 2>&1 <<< "$b" || { sleep "${PR_WATCH_POLL:-60}"; continue; }
  f=$(jq -r '[.[]|select(.bucket=="fail")|.name]|join(",")' <<< "$b")
  [ -n "$f" ] && { s="CHECKS_FAILED: $f"; break; }
  skipped=$(jq -r --argjson req "$req" '[. as $c | $req[] | . as $r | select(any($c[]; .name==$r and .bucket=="skipping") and (any($c[]; .name==$r and (.bucket=="pass" or .bucket=="fail" or .bucket=="pending")) | not))] | join(",")' <<< "$b")
  pending=$(jq -r 'any(.[]; .bucket=="pending")' <<< "$b")
  cancelled=$(jq -r '[.[]|select(.bucket=="cancel")|.name]|join(",")' <<< "$b")
  if [ -n "$cancelled" ] && [ "$pending" = false ]; then
    now=$(date +%s)
    [ -n "$cancelled_since" ] || cancelled_since=$now
    [ "$((now - cancelled_since))" -ge "${PR_WATCH_CANCEL:-5400}" ] && { s="CHECKS_CANCELLED: $cancelled"; break; }
  else
    cancelled_since=
  fi
  if [ -n "$skipped" ] && [ "$pending" = false ]; then
    if [ "$skipped" = "$previous_skipped" ]; then
      skip_count=$((skip_count+1))
    else
      skip_count=1
    fi
    previous_skipped=$skipped
    [ "$skip_count" -ge 3 ] && { s="REQUIRED_SKIPPED: $skipped"; break; }
  else
    skip_count=0
    previous_skipped=
  fi
  if [ "$pending" = true ] && [ -n "${PR_WATCH_WAKE:-}" ]; then
    sh -c "$PR_WATCH_WAKE" >/dev/null 2>&1 || true
  fi
  queued=$(jq -r '[.[] | select(.state=="QUEUED" or .state=="PENDING" or .state=="WAITING") | .name] | join(",")' <<< "$b")
  if [ -n "$queued" ] && [ "$(jq -r 'any(.[]; .state=="IN_PROGRESS")' <<< "$b")" = false ]; then
    now=$(date +%s)
    [ -n "$queued_since" ] || queued_since=$now
    [ "$((now - queued_since))" -ge "${PR_WATCH_STALL:-600}" ] && { s="STALLED_QUEUED: $queued"; break; }
  else
    queued_since=
  fi
  if [ "$(jq -r --argjson req "$req" 'length > 0 and all(.[]; .bucket=="pass" or .bucket=="skipping")
    and (. as $c | if ($req|length) > 0 then ($req | all(.[]; . as $r | any($c[]; .name==$r and .bucket=="pass"))) else any(.[]; .bucket=="pass") end)' <<< "$b")" = true ]; then
    g=$((g+1))
    [ "$g" -ge 3 ] && { s=GREEN_NOT_MERGED; break; }
  else
    g=0
  fi
  sleep "${PR_WATCH_POLL:-60}"
done
echo "$s"
