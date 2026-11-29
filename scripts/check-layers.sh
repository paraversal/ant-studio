#!/usr/bin/env bash
# Enforce crate layering. Only [dependencies] and [build-dependencies] are checked, for every
# target: [dev-dependencies] never ship.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

status=0

# The names a manifest ships, one per line: `dep = …`, `dep.workspace = true`,
# `[dependencies.dep]`, and the real name behind `alias = { package = "dep" }`.
shipped_deps() {
    awk '
        /^[[:space:]]*\[/ {
            section = ($0 ~ /(^[[:space:]]*\[|\.)(build-)?dependencies[].]/)
            if (section && match($0, /dependencies\.[^]]+/)) {
                print substr($0, RSTART + 13, RLENGTH - 13)
            }
            next
        }
        !section || /^[[:space:]]*(#|$)/ { next }
        {
            name = $0
            sub(/^[[:space:]]*/, "", name)
            sub(/[[:space:]]*[.=].*/, "", name)
            print name
            if (match($0, /package[[:space:]]*=[[:space:]]*"[^"]+"/)) {
                real = substr($0, RSTART, RLENGTH)
                sub(/^[^"]*/, "", real)
                print real
            }
        }
    ' "$1" | tr -d "\"' "
}

check() {
    local crate="$1"
    shift
    local manifest="crates/$crate/Cargo.toml"
    if [[ ! -f "$manifest" ]]; then
        echo "layer check: $manifest is missing; update scripts/check-layers.sh" >&2
        status=1
        return 0
    fi
    local deps
    deps="$(shipped_deps "$manifest")"
    local dep
    for dep in "$@"; do
        if grep -qxF "$dep" <<<"$deps"; then
            echo "layer violation: crates/$crate must not depend on $dep" >&2
            status=1
        fi
    done
}

check ant-center-core tauri rusqlite specta tiny_http kit-ipc ant-center-store ant-center-platform ant-center-service
check ant-center-store tauri specta ant-center-platform ant-center-service
check ant-center-platform tauri rusqlite ant-center-store ant-center-service
check ant-center-service tauri tiny_http
check ant-center-cli tauri rusqlite specta tiny_http ant-center-store

if [[ $status -eq 0 ]]; then
    echo "layers ok"
fi
exit "$status"
