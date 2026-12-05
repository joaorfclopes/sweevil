---
name: instruction-token-audit
description: Use when the owner asks about the token cost or optimization of their rules or instruction files (CLAUDE.md, AGENTS.md, skills, hooks, memory). Measures real load frequency and agent behaviour (models, session length, cache misses, whole reads, subagent use) and ranks fixes by tokens saved × loads.
---

# Instruction token audit

Read-only: the audit edits nothing. It ends with a ranked proposal; fixes then go through the project's normal edit rules.

Right after a session edits instruction files, a background check follows `change-check.md` instead of this full audit.

Cost model: text in context is re-sent on every later API call of that session. The cost of a piece of text is its tokens × the calls that carry it ("token-calls"). Cached reads are cheaper per token, but every token still fills the context and brings handoffs and compaction sooner. Rank by token-calls, never by file size alone. Estimate tokens as bytes / 4 (about ±15%) and say so.

Set once and reuse in every command below:

```bash
root=$(git rev-parse --show-toplevel); repo=$(basename "$root"); days=7
mem="$HOME/.claude/projects/$(printf %s "$root" | sed 's|[^A-Za-z0-9]|-|g')/memory"
out=<your scratchpad dir>
```

## 1. Inventory

List every instruction file with its size. Always loaded: `~/.claude/CLAUDE.md` and its `@` imports, the repo's `CLAUDE.md`, `CLAUDE.local.md`, `.claude/CLAUDE.md`, `$mem/MEMORY.md`, `~/.codex/AGENTS.md` and `AGENTS.md` (Codex, every session). Loaded by role or on demand: `.claude/skills/**`, `.claude/agents/**`, any other `.md` under `.claude/` (briefs, profiles), `~/.claude/skills/*/SKILL.md`, `$mem/*.md`. Nested `CLAUDE.md` files load when a session reads files in their directory.

```bash
{ ls ~/.claude/CLAUDE.md ~/.codex/AGENTS.md "$mem"/*.md
  grep -ho '^@[^ ]*' ~/.claude/CLAUDE.md "$root/CLAUDE.md" | sed "s|^@~/|$HOME/|; s|^@\([^/]\)|$HOME/.claude/\1|"
  find "$root" \( -name node_modules -o -name .git -o -name worktrees \) -prune -o \( -name 'CLAUDE*.md' -o -name AGENTS.md \) -print
  find "$root/.claude" \( -name worktrees -o -name node_modules \) -prune -o \( -name '*.md' -o -name '*.txt' \) -print
  find ~/.claude/skills -maxdepth 2 -name SKILL.md
} 2>/dev/null | sort -u | while read -r f; do printf '%6d tok  %s\n' $(( $(wc -c <"$f") / 4 )) "$f"; done | sort -rn
```

For every file over about 1,000 tokens, list its sections with sizes:

```bash
awk '/^#{1,3} /{if(h)printf "%6d tok %s\n",n/4,h; h=$0; n=0; next}{n+=length($0)+1}END{printf "%6d tok %s\n",n/4,h}' <file>
```

Read every file you rank. Duplication and dead text show only when you read them.

## 2. Hooks and plugins

List the hooks in `~/.claude/settings.json`, `.claude/settings.json` and `.claude/settings.local.json`, and the hooks of each enabled plugin (`enabledPlugins`; its `.claude-plugin/plugin.json` or `hooks/hooks.json` under `~/.claude/plugins/cache/`):

```bash
jq -r '.hooks // {} | to_entries[] | .key as $e | .value[] | .matcher as $m | .hooks[] | "\($e) [\($m // "-")] \(.command[0:120])"' <settings or plugin json>
```

Text reaches the context from `SessionStart`, `UserPromptSubmit` and `SubagentStart` output, and from `additionalContext` or deny reasons of tool hooks. Never run a hook to measure it: step 3 measures what hooks really injected. Read a hook's script only to explain or fix it. For a plugin, look for a switch before proposing a fork (grep its hook sources for `process.env.` and config file names).

## 3. Real load frequency

Claude Code transcripts: `~/.claude/projects/*<repo>*/*.jsonl` (worktrees and workspaces of the repo have their own folders with the repo name in them). Run this with the files and skill names you want to weigh as arguments, for example `AGENTS.md task-flow/SKILL.md "skills get orchestration"`:

```bash
cat > "$out/loads.py" <<'PY'
import json, glob, os, sys, time, collections as C
repo, days, keys = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
cut = time.time() - days * 86400; S = C.Counter(); K = C.Counter(); H = C.defaultdict(lambda: [0, 0, 0]); n = calls = 0
for t in glob.glob(os.path.expanduser(f'~/.claude/projects/*{repo}*/*.jsonl')):
    if os.path.getmtime(t) < cut: continue
    ev = [json.loads(l) for l in open(t, errors='ignore') if l.startswith('{')]
    at = [i for i, e in enumerate(ev) if e.get('type') == 'assistant']; n += 1; calls += len(at)
    after = lambda i: sum(1 for k in at if k > i); seen = set()
    for i, e in enumerate(ev):
        a = e.get('attachment') or {}
        if a.get('content') and a.get('type') in ('hook_additional_context', 'hook_success'):
            h = H[a.get('hookName')]; h[0] += 1; h[1] += len(str(a['content'])); h[2] += after(i)
        for x in (e.get('message') or {}).get('content') or []:
            if e.get('type') == 'assistant' and isinstance(x, dict) and x.get('type') == 'tool_use':
                s = json.dumps(x.get('input'))
                for k in keys:
                    if k in s and k not in seen: seen.add(k); S[k] += 1; K[k] += after(i)
print(f'sessions={n} calls={calls} days={days}')
for k in keys: print(f'LOAD {k}: sessions={S[k]} calls_after={K[k]}')
for h, (m, ch, ca) in sorted(H.items(), key=lambda x: -x[1][1] * max(x[1][2], 1) / max(x[1][0], 1)): print(f'HOOK {h}: injections={m} avg_tok={ch // max(m, 1) // 4} calls_after={ca}')
PY
python3 -I "$out/loads.py" "$repo" "$days" <keys>
```

- A file's token-calls: its tokens × `calls_after`. Always-loaded text: its tokens × the total `calls`. A hook: `avg_tok` × `calls_after`.
- Counts cover Read, Bash and Skill tool loads. A brief passed as a worker's prompt is loaded once per worker session even when no tool reads it.
- Roles: split sessions by their first user message (a brief's title, a kickoff phrase) when the project runs workers with briefs. Report which role loads which file, and which sections each role actually needs.

Codex sessions: `~/.codex/sessions/**/rollout-*.jsonl`, first line `session_meta` with `payload.cwd`; each `token_count` event is one call. The `developer` messages show everything Codex injects, including the skills listing:

```bash
n=0; c=0; for f in $(find ~/.codex/sessions -name 'rollout-*.jsonl' -mtime -$days); do head -1 "$f" | grep -q "\"cwd\":\"[^\"]*$repo" || continue; n=$((n+1)); c=$((c+$(grep -c '"type":"token_count"' "$f"))); done; echo "codex sessions=$n calls=$c"
f=<a recent rollout of this repo>; jq -r 'select(.type=="response_item" and .payload.role=="developer") | .payload.content[]?.text // empty | "\(length/4|floor) tok :: \(.[0:100]|gsub("\n";" "))"' "$f"
```

Break a large skills listing down by plugin prefix (`- <plugin>:<skill>` lines) and by source folder (`~/.codex/skills`, `~/.agents/skills`, plugins). Skills a Codex worker never uses in this repo are pure cost, unless they ship with the tool (see "What to look for").

### Behaviour

How sessions use their context, per role. The last argument is the context window the project's context guard uses (e.g. 200000):

```bash
cat > "$out/behaviour.py" <<'PY'
import json, glob, os, re, sys, time, collections as C
repo, days, lim = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
cut = time.time() - days * 86400; R = C.defaultdict(C.Counter); big = []; seen = set()
def text(c): return c if isinstance(c, str) else ' '.join(str(x.get('text', '')) for x in c or [] if isinstance(x, dict))
for t in glob.glob(os.path.expanduser(f'~/.claude/projects/*{repo}*/**/*.jsonl'), recursive=True):
    if os.path.getmtime(t) < cut: continue
    ev = [json.loads(l) for l in open(t, errors='ignore') if l.startswith('{')]
    k0 = next((e['requestId'] for e in ev if e.get('requestId')), t)
    if k0 in seen: continue
    seen.add(k0); first = next((text(e['message'].get('content')) for e in ev if e.get('type') == 'user'), '')
    m = re.search(r'# (\w+) brief', first)
    role = 'subagent' if '/subagents/' in t else m.group(1).lower() if m else 'owner chat'
    r = R[role]; r['sessions'] += 1; ctx = {}; use = {}
    for e in ev:
        msg = e.get('message') or {}; body = msg.get('content') if isinstance(msg.get('content'), list) else []
        if e.get('type') == 'system' and e.get('subtype') == 'compact_boundary': r['compactions'] += 1
        if e.get('type') == 'assistant' and msg.get('usage') and msg.get('model') != '<synthetic>':
            u = msg['usage']; k = e.get('requestId') or msg.get('id')
            if k not in ctx:
                ctx[k] = u['input_tokens'] + u.get('cache_read_input_tokens', 0) + u.get('cache_creation_input_tokens', 0)
                r['cache read'] += u.get('cache_read_input_tokens', 0); r['cache write'] += u.get('cache_creation_input_tokens', 0)
                r[f"model {msg['model']} {e.get('effort')}"] += 1
        for x in body:
            if not isinstance(x, dict): continue
            if x.get('type') == 'tool_use':
                i = x.get('input') or {}; use[x['id']] = (x['name'], str(i.get('file_path') or i.get('command', ''))[:70])
                if x['name'] == 'Agent': r[f"agent {i.get('subagent_type')}"] += 1
                if x['name'] == 'Read': r['read ranged' if 'limit' in i or 'offset' in i else 'read whole'] += 1
            if x.get('type') == 'tool_result' and x.get('tool_use_id') in use:
                n = len(text(x.get('content'))); r['output chars'] += n; big.append((n, role, *use[x['tool_use_id']]))
    c = list(ctx.values()); r['calls'] += len(c); over = [i for i, v in enumerate(c) if v > lim * .7]
    if over: r['sessions past 70%'] += 1; r['calls after 70%'] += len(c) - over[0]
for role, r in sorted(R.items(), key=lambda x: -x[1]['calls']): print(role, dict(r))
for b in sorted(big, reverse=True)[:15]: print('BIG', *b)
PY
python3 -I "$out/behaviour.py" "$repo" "$days" 200000
```

- Models and efforts per role against the project's model rules. `owner chat` holds every session without a brief, orchestrators included: split it by first message when it is large.
- Session length: `sessions past 70%`, the calls they ran after it (a hand-off rule that works keeps this to a few) and `compactions`.
- Cache: `cache write` beyond each session's first call is misses (idle gaps, model switches, instructions edited mid-chat).
- Subagents: `agent <type>` counts. A read-only helper the rules name but no session calls is a finding.
- Reads and outputs: `read whole` against `read ranged`, and the `BIG` lines (largest outputs, with tool and path). Whole reads of specs, docs or saved outputs ("Output too large", `tool-results/*.txt`) are fixable with a reading rule.
- Codex: each rollout's `turn_context` gives `model` and `effort`; compare them with the project's dispatch rules, and check that its briefs tell Codex to keep only the tail of test output.

## 4. What to look for

- Always loaded, rarely used: sections whose trigger is rare (one-off setup, one credential, one environment, a mode), sections that apply only to sessions the owner opens but also load in every worker, history in rules (dates, "tested on", PR numbers, open plans).
- Loaded by a role that never uses it: build a role × section matrix for every shared file (profiles, AGENTS.md read by every chat). A section only one role needs belongs in a file only that role reads.
- Duplication: the same rule in two files that load together, or in a file and a skill description or hook that already enforces it. Grep a distinctive phrase of each rule across all files. A hook that enforces a rule makes long prose about it redundant.
- Whole-file reads for one section: "as X's section Y says" makes agents read all of X. Point at a small file or a short section.
- Splits: text for a rare mode or rare path moves to its own file beside its parent, with one pointer line in the parent that names the trigger (pattern: a skill's `unattended.md` read only when the run is unattended).
- Hook text that accumulates: per-prompt or per-tool-call injections stay in context for the rest of the session. Prefer once per session, on threshold crossing, or a plugin switch that drops the repeat.
- Listings: skill and agent descriptions load every session, for Claude and for Codex; unused plugins and synced skills add to every call.
- Never propose disabling what ships by default with Claude Code or Codex: native skills (`~/.codex/skills/.system`, Claude Code's built-in skills), built-in apps and features (Codex `features.apps`, recommended plugins), the tools' own system prompts. Only what the owner or a third party added (plugins, synced skills, MCP servers, hooks) is a candidate. Report the native cost as a fact, not a fix.
- Keep safety rules (destructive actions, secrets, merge guards) at each role's entry point even when that duplicates them: a few tokens are cheap insurance. Say so instead of proposing to cut them.

## 5. Report

Answer in the chat:

1. Totals for the window: Claude sessions and calls, Codex sessions and calls, and the always-loaded tokens per call for each.
2. Per file: tokens, who loads it and when (every session, each role, on demand), measured sessions and `calls_after`, token-calls.
3. Findings: duplication, always-loaded but rarely used text, wrong-role loads, accumulating hook text, each with the files and lines; then the behaviour findings (wrong model or effort, sessions run past 70%, cache misses, unused subagents, whole reads), each with its numbers.
4. Fixes ranked by token-calls saved per window (tokens saved per load × calls that carry it). Each row: the fix, the files, tokens saved per load, the calls it applies to, token-calls saved, effort, and risk. Mark estimates and unmeasured items as such.

Threshold: recommend only fixes that save at least 5M token-calls per window or 2% of the window's instruction token-calls, whichever is higher. List the rest in one line as "below threshold, skip". If none passes, say "Nothing above the threshold" and stop there: every edit costs a PR, cache rewrites and rule churn. Findings already fixed by changes merged inside the window (check `git log --since`) are reported as fixed, not as fixes, and the next audit waits for a window of data after them.

Then offer to write the plan into the project's docs or to start the fixes. Do not apply any without the owner's go.
