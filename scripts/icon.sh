#!/usr/bin/env bash
# Pad assets/icon.png to the Dock template and build the Tauri icon set.
set -euo pipefail
cd "$(dirname "$0")/.."

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
swift scripts/pad-icon.swift assets/icon.png "$tmp/icon.png"
bun run --cwd app tauri icon "$tmp/icon.png"
shasum -a 256 < assets/icon.png > app/src-tauri/icons/source.sha256
