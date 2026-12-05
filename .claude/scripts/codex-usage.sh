#!/usr/bin/env bash
# Prints Codex plan usage from the newest rollout that carries rate limits:
#   5h=<pct> weekly=<pct> max=<pct> reset=<epoch of the highest window>
# A window whose reset time has passed counts as 0. Prints "unknown" if no data, or if
# max is 95 or more in a log older than 60 minutes: a reset the owner bought before the
# window ends shows only after the next Codex job, so stale data must not stop the work.
# Never run `codex exec` to refresh it.
exec python3 -I - <<'PY'
import glob, json, os, time

files = sorted(glob.glob(os.path.expanduser("~/.codex/sessions/*/*/*/rollout-*.jsonl")), key=os.path.getmtime, reverse=True)
now = time.time()
for path in files[:15]:
    rl = None
    with open(path, errors="ignore") as fh:
        for line in fh:
            if '"rate_limits"' in line:
                try:
                    rl = json.loads(line)["payload"]["rate_limits"] or rl
                except (KeyError, ValueError, TypeError):
                    continue
    if not rl or not rl.get("primary") or not rl.get("secondary"):
        continue
    vals = []
    for key in ("primary", "secondary"):
        w = rl[key]
        vals.append((0.0 if w["resets_at"] < now else float(w["used_percent"]), w["resets_at"]))
    top = max(vals)
    age = (now - os.path.getmtime(path)) / 60
    if top[0] >= 95 and age > 60:
        print(f"unknown (stale: max={top[0]:.0f} seen {age:.0f} min ago)")
        raise SystemExit(0)
    print(f"5h={vals[0][0]:.0f} weekly={vals[1][0]:.0f} max={top[0]:.0f} reset={top[1]}")
    raise SystemExit(0)
print("unknown")
PY
