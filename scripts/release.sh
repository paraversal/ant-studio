#!/usr/bin/env bash
# Build the universal DMG and print or update the Homebrew cask values. Never tags,
# pushes or publishes; that is a person's step.
#
#   scripts/release.sh            refuses a dirty tree or an existing v<version> tag
#   scripts/release.sh --no-tag   skips the tag check (CI)
set -euo pipefail
cd "$(dirname "$0")/.."

check_tag=true
for arg in "$@"; do
  case "$arg" in
    --no-tag) check_tag=false ;;
    *) echo "unknown option: $arg (use --no-tag)" >&2; exit 2 ;;
  esac
done

app_name=$(bun -e 'console.log(JSON.parse(await Bun.file("app/src-tauri/tauri.conf.json").text()).productName)')
version=$(cargo pkgid -p ant-center-app); version=${version##*[@#]}
slug=ant-center
tag="v$version"

if [ -n "$(git status --porcelain)" ]; then
  echo "refusing to release from a dirty tree:" >&2
  git status --short >&2
  exit 1
fi
if $check_tag && git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
  echo "refusing: tag $tag already exists" >&2
  exit 1
fi

bun run bundle
dmg="target/release-dmg/${slug}-${version}.dmg"

# The DMG as a person gets it: it mounts, the app in it is signed and whole, and it starts.
mount=$(mktemp -d)
data=$(mktemp -d)
app_pid=
cleanup() {
  if [ -n "$app_pid" ]; then kill "$app_pid" 2>/dev/null || true; fi
  hdiutil detach -quiet "$mount" 2>/dev/null || true
  rm -rf "$data"
  rmdir "$mount" 2>/dev/null || true
}
trap cleanup EXIT
hdiutil attach -quiet -nobrowse -readonly -mountpoint "$mount" "$dmg"
codesign --verify --deep --strict "$mount/$app_name.app"
if pgrep -f "$app_name.app/Contents/MacOS" >/dev/null 2>&1; then
  echo "quit $app_name first: only one can run, so the new one could not be checked" >&2
  exit 1
fi
binary=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$mount/$app_name.app/Contents/Info.plist")
ANT_CENTER_DATA_DIR="$data" "$mount/$app_name.app/Contents/MacOS/$binary" &
app_pid=$!
for _ in 1 2 3 4 5; do
  sleep 1
  kill -0 "$app_pid" 2>/dev/null || { echo "the app in $dmg does not stay up" >&2; exit 1; }
done
kill "$app_pid"
wait "$app_pid" 2>/dev/null || true
app_pid=
echo "checked $dmg: signed, starts and quits"

sha=$(awk '{print $1}' "$dmg.sha256")
echo "$dmg"
echo "sha256 $sha"

if [ -n "${ANT_CENTER_TAP_DIR:-}" ] && [ -f "$ANT_CENTER_TAP_DIR/Casks/ant-center.rb" ]; then
  sed -i '' -e "s/^  version \".*\"/  version \"$version\"/" \
    -e "s/^  sha256 \".*\"/  sha256 \"$sha\"/" "$ANT_CENTER_TAP_DIR/Casks/ant-center.rb"
  echo "updated $ANT_CENTER_TAP_DIR/Casks/ant-center.rb (review, commit and push it yourself)"
else
  printf 'cask:\n  version "%s"\n  sha256 "%s"\n' "$version" "$sha"
fi
