#!/usr/bin/env bash
# Prints Claude plan usage from the rate-limit event of one tiny headless call:
#   5h=<pct> weekly=<pct> max=<pct> reset=<epoch of the highest window>
# Caches the line for 10 minutes. Prints "unknown" if no data.
cache=${TMPDIR:-/tmp}/claude-usage-$(id -u)
if [ -f "$cache" ] && [ $(( $(date +%s) - $(stat -f %m "$cache" 2>/dev/null || stat -c %Y "$cache") )) -lt 600 ]; then
  cat "$cache"; exit 0
fi
out=$(cd "${TMPDIR:-/tmp}" && timeout 90 claude -p "Reply with: ok" --model claude-haiku-5-5 --output-format stream-json --verbose \
  --max-turns 1 --tools "" --system-prompt "Reply briefly." --setting-sources "" --no-session-persistence 2>/dev/null \
  | jq -r 'select(.type=="rate_limit_event") | .rate_limit_info.unifiedWindows | select(.five_hour and .seven_day)
    | [(.five_hour.utilization * 100 | round), (.seven_day.utilization * 100 | round), .five_hour.resetsAt, .seven_day.resetsAt]
    | if .[0] >= .[1] then "5h=\(.[0]) weekly=\(.[1]) max=\(.[0]) reset=\(.[2])" else "5h=\(.[0]) weekly=\(.[1]) max=\(.[1]) reset=\(.[3])" end' | tail -1)
[ -n "$out" ] || { echo unknown; exit 0; }
echo "$out" | tee "$cache"
