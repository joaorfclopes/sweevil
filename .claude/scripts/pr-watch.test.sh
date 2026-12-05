#!/usr/bin/env bash
set -euo pipefail

watcher="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/pr-watch.sh"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/gh" <<'STUB'
#!/usr/bin/env bash
if [ "$2" = view ]; then
  if [ -n "${TEST_VIEW_FAIL:-}" ] && [ ! -f "$TEST_VIEW_FAIL" ]; then
    touch "$TEST_VIEW_FAIL"
    echo 'error connecting to api.github.com' >&2
    exit 1
  fi
  printf '%s false\n' "${TEST_STATE:-OPEN}"
else
  if [ -n "${TEST_COUNTER:-}" ] && [ ! -f "$TEST_COUNTER" ]; then
    touch "$TEST_COUNTER"
    printf '%s\n' "$TEST_FIRST_CHECKS"
  else
    printf '%s\n' "$TEST_CHECKS"
  fi
fi
STUB
chmod +x "$tmp/gh"
export PATH="$tmp:$PATH" PR_WATCH_POLL=0 PR_WATCH_STALL=0
failures=0
assert_output() {
  local name=$1 expected=$2 actual
  shift 2
  actual=$(bash "$watcher" 123 "$@")
  if [ "$actual" = "$expected" ]; then
    printf 'ok: %s\n' "$name"
  else
    printf 'FAIL: %s (expected %s, got %s)\n' "$name" "$expected" "$actual"
    failures=$((failures + 1))
  fi
}
export TEST_CHECKS='[{"name":"check","bucket":"fail","state":"COMPLETED"}]'
assert_output fail 'CHECKS_FAILED: check'
export TEST_CHECKS='[{"name":"check","bucket":"cancel","state":"COMPLETED"}]' PR_WATCH_CANCEL=0
assert_output cancelled 'CHECKS_CANCELLED: check'
export TEST_CHECKS='[{"name":"failed","bucket":"fail","state":"COMPLETED"},{"name":"cancelled","bucket":"cancel","state":"COMPLETED"}]'
assert_output fail_and_cancel 'CHECKS_FAILED: failed'
unset PR_WATCH_CANCEL
export TEST_CHECKS='[{"name":"check","bucket":"skipping","state":"COMPLETED"},{"name":"e2e","bucket":"skipping","state":"COMPLETED"}]'
assert_output skipped 'REQUIRED_SKIPPED: check,e2e' check e2e
export TEST_CHECKS='[{"name":"check","bucket":"pending","state":"QUEUED"},{"name":"e2e","bucket":"pending","state":"WAITING"}]'
export PR_WATCH_WAKE="touch '$tmp/woken'"
assert_output queued 'STALLED_QUEUED: check,e2e'
if [ -f "$tmp/woken" ]; then
  printf 'ok: wake\n'
else
  printf 'FAIL: wake\n'
  failures=$((failures + 1))
fi
unset PR_WATCH_WAKE
export TEST_CHECKS='[{"name":"check","bucket":"pass","state":"COMPLETED"},{"name":"e2e","bucket":"pass","state":"COMPLETED"}]'
assert_output green GREEN_NOT_MERGED check e2e
export TEST_FIRST_CHECKS='[{"name":"check","bucket":"cancel","state":"COMPLETED"}]'
export TEST_COUNTER="$tmp/counter" PR_WATCH_CANCEL=5400
assert_output transient_cancel GREEN_NOT_MERGED check e2e
rm -f "$tmp/counter"
unset PR_WATCH_CANCEL
export TEST_FIRST_CHECKS='[{"name":"check","bucket":"skipping","state":"COMPLETED"},{"name":"e2e","bucket":"skipping","state":"COMPLETED"}]'
export TEST_COUNTER="$tmp/counter"
assert_output transient_skip GREEN_NOT_MERGED check e2e
rm -f "$tmp/counter"
export TEST_FIRST_CHECKS='error connecting to api.github.com'
assert_output checks_api_error GREEN_NOT_MERGED check e2e
unset TEST_COUNTER TEST_FIRST_CHECKS
export TEST_CHECKS='[{"name":"e2e","bucket":"skipping","state":"COMPLETED"},{"name":"e2e-shard","bucket":"pending","state":"IN_PROGRESS"},{"name":"check","bucket":"pending","state":"IN_PROGRESS"}]'
assert_output skip_while_pending OPEN check e2e
export TEST_STATE=MERGED
assert_output merged MERGED
export TEST_VIEW_FAIL="$tmp/view-fail"
assert_output view_api_error MERGED
unset TEST_VIEW_FAIL
[ "$failures" -eq 0 ]
