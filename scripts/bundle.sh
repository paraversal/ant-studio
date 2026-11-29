#!/usr/bin/env bash
# Build a universal .app and .dmg in target/release-dmg/. Ad hoc signed.
#
#   scripts/bundle.sh             build and sign
#   scripts/bundle.sh --install   ...then copy it to /Applications
#   scripts/bundle.sh --open      ...then launch it
set -euo pipefail
cd "$(dirname "$0")/.."

install=false
open_after=false
for arg in "$@"; do
  case "$arg" in
    --install) install=true ;;
    --open) open_after=true ;;
    *) echo "unknown option: $arg (use --install, --open)" >&2; exit 2 ;;
  esac
done

app_name=$(bun -e 'console.log(JSON.parse(await Bun.file("app/src-tauri/tauri.conf.json").text()).productName)')
version=$(cargo pkgid -p ant-center-app); version=${version##*[@#]}
slug=ant-center

# Drawing the icons again rewrites fifty tracked files, so only when the source changed.
if [ "$(cat app/src-tauri/icons/source.sha256 2>/dev/null)" != "$(shasum -a 256 < assets/icon.png)" ]; then
  bun run icon
fi
bun run --cwd app tauri build --target universal-apple-darwin --bundles app
app=$(find target/universal-apple-darwin/release/bundle/macos -maxdepth 1 -name '*.app' -print -quit)
[ -n "$app" ] || { echo "no .app was built" >&2; exit 1; }

codesign --force --deep --sign - "$app"
out=target/release-dmg
rm -rf "$out"
mkdir -p "$out"
dmg="$out/${slug}-${version}.dmg"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
ditto "$app" "$stage/$(basename "$app")"
ln -s /Applications "$stage/Applications"
hdiutil create -quiet -volname "$app_name" -srcfolder "$stage" -fs HFS+ -format UDZO -ov "$dmg"
shasum -a 256 "$dmg" > "$dmg.sha256"
echo "built $app"
echo "built $dmg"
echo "sha256 $(awk '{print $1}' "$dmg.sha256")"

if $install; then
  if pgrep -f "$app_name.app/Contents/MacOS" >/dev/null 2>&1; then
    echo "quit $app_name before installing" >&2
    exit 1
  fi
  ditto "$app" "/Applications/$app_name.app"
  echo "installed /Applications/$app_name.app"
fi
if $open_after; then open "$app"; fi
