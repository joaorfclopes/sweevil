#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 2 || $# -gt 4 ]]; then
  echo "Usage: $0 <url> <out.png> [device name] [wait seconds]" >&2
  exit 1
fi

if ! command -v xcrun >/dev/null 2>&1; then
  echo "Error: xcrun is required." >&2
  exit 1
fi

url=$1
output=$2
device_name=${3:-iPhone 17 Pro}
wait_seconds=${4:-5}
device=$(xcrun simctl list devices available -j | jq -r --arg name "$device_name" '
  [.devices | to_entries[]
    | select(.key | test("^com\\.apple\\.CoreSimulator\\.SimRuntime\\.iOS-26-[0-9]+(-[0-9]+)?$"))
    | .key as $runtime
    | .value[] | select(.name == $name and .isAvailable == true)
    | {version: ($runtime | split("iOS-")[1] | split("-") | map(tonumber)), udid, state}]
  | sort_by(.version) | last | if . then [.udid, .state] | @tsv else empty end
')

if [[ -z $device ]]; then
  echo "Error: no available iOS 26.x simulator named '$device_name' found." >&2
  exit 1
fi

IFS=$'\t' read -r udid state <<< "$device"
if [[ $state != Booted ]]; then
  if ! boot_output=$(xcrun simctl boot "$udid" 2>&1); then
    if [[ $boot_output != *"already booted"* && $boot_output != *"current state: Booted"* ]]; then
      echo "$boot_output" >&2
      exit 1
    fi
  fi
fi
xcrun simctl bootstatus "$udid" -b
xcrun simctl openurl "$udid" "$url"
sleep "$wait_seconds"
xcrun simctl io "$udid" screenshot "$output"
echo "$output"
