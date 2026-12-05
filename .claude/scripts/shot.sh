#!/usr/bin/env bash
# Wraps a PNG in an Orca chat visual and prints the line to put in the reply
# (also queued in .pending-visuals for visuals-gate.sh):
#   ::orca-visual{file="shot-<name>.html" title="<title>"}
png=${1:?usage: shot.sh <absolute PNG path> [title]}
title=${2:-$(basename "$png")}
dir=${ORCA_CHAT_SCRATCH_DIR:?ORCA_CHAT_SCRATCH_DIR is not set: not an Orca chat}
[ -f "$png" ] || { echo "no such file: $png" >&2; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
src=$png
for w in 1600 1200 900 700 500; do
  [ $(( $(wc -c < "$src") * 4 / 3 )) -lt 500000 ] && break
  sips -s format jpeg -s formatOptions 70 --resampleWidth "$w" "$png" --out "$tmp/s.jpg" > /dev/null
  src=$tmp/s.jpg
done
[ $(( $(wc -c < "$src") * 4 / 3 )) -lt 500000 ] || { echo "image still over 500 KB after resizing: $png" >&2; exit 1; }
case $src in *.jpg) mime=image/jpeg ;; *) mime=image/png ;; esac
name=shot-$(printf '%s' "$(basename "${png%.*}")" | tr -c 'A-Za-z0-9._-' '-' | cut -c1-40)-$(date +%s).html
esc=$(printf '%s' "$title" | sed 's/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g; s/"/\&quot;/g')
{
  printf '<!doctype html><meta charset="utf-8"><title>%s</title>' "$esc"
  printf '<body style="margin:0;background:var(--background,#fff);color:var(--foreground,#171717);font-family:var(--font-sans,sans-serif)">'
  printf '<figure style="margin:0"><img alt="%s" style="display:block;max-width:100%%;height:auto" src="data:%s;base64,' "$esc" "$mime"
  base64 < "$src" | tr -d '\n'
  printf '"><figcaption style="font-size:12px;padding:4px 0;color:var(--muted-foreground,#737373)">%s</figcaption></figure></body>\n' "$esc"
} > "$dir/$name"
printf '::orca-visual{file="%s" title="%s"}\n' "$name" "$(printf '%s' "$title" | tr -d '"')" | tee -a "$dir/.pending-visuals"
