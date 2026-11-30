#!/usr/bin/env bash
# Build desktop bundles for the host platform:
# - macOS: universal .app and .dmg in target/release-dmg/ (ad hoc signed)
# - Linux: .deb and .AppImage in target/release-linux/
#
#   scripts/bundle.sh             build (and sign on macOS)
#   scripts/bundle.sh --install   ...then install (/Applications on macOS, ~/.local/bin/ant-center on Linux)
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

sha256_cmd() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$@"
  else
    shasum -a 256 "$@"
  fi
}

os=$(uname -s)
app_name=$(bun -e 'console.log(JSON.parse(await Bun.file("app/src-tauri/tauri.conf.json").text()).productName)')
version=$(cargo pkgid -p ant-center-app); version=${version##*[@#]}
slug=ant-center

# Drawing the icons again rewrites fifty tracked files, so only when the source changed.
source_hash=$(sha256_cmd < assets/icon.png | awk '{print $1}')
saved_hash=$(awk '{print $1}' app/src-tauri/icons/source.sha256 2>/dev/null || true)
if [ "$saved_hash" != "$source_hash" ]; then
  if [ "$os" = "Darwin" ] && command -v swift >/dev/null 2>&1; then
    bun run icon
  else
    echo "warning: assets/icon.png changed, but icon regeneration requires macOS swift; using committed icons" >&2
  fi
fi

case "$os" in
  Darwin)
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
    (cd "$out" && sha256_cmd "$(basename "$dmg")" > "$(basename "$dmg").sha256")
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
    ;;
  Linux)
    bun run --cwd app tauri build --bundles deb,appimage
    deb=$(find target/release/bundle/deb -maxdepth 1 -name '*.deb' -print -quit)
    appimage=$(find target/release/bundle/appimage -maxdepth 1 -name '*.AppImage' -print -quit)
    [ -n "$deb" ] || [ -n "$appimage" ] || { echo "no Linux bundle was built" >&2; exit 1; }

    out=target/release-linux
    rm -rf "$out"
    mkdir -p "$out"
    arch=$(uname -m)
    built_appimage=
    if [ -n "$deb" ]; then
      deb_out="$out/${slug}-${version}-linux-${arch}.deb"
      cp "$deb" "$deb_out"
      (cd "$out" && sha256_cmd "$(basename "$deb_out")" > "$(basename "$deb_out").sha256")
      echo "built $deb_out"
    fi
    if [ -n "$appimage" ]; then
      appimage_out="$out/${slug}-${version}-linux-${arch}.AppImage"
      cp "$appimage" "$appimage_out"
      chmod +x "$appimage_out"
      (cd "$out" && sha256_cmd "$(basename "$appimage_out")" > "$(basename "$appimage_out").sha256")
      built_appimage="$appimage_out"
      echo "built $appimage_out"
    fi

    if $install; then
      if [ -n "$built_appimage" ]; then
        mkdir -p "$HOME/.local/bin"
        cp "$built_appimage" "$HOME/.local/bin/ant-center"
        chmod +x "$HOME/.local/bin/ant-center"
        echo "installed $HOME/.local/bin/ant-center"
      else
        echo "install the .deb package with: sudo dpkg -i $out/${slug}-${version}-linux-${arch}.deb"
      fi
    fi
    if $open_after; then
      if [ -n "$built_appimage" ]; then
        nohup "$built_appimage" >/dev/null 2>&1 &
      else
        echo "launch ant-center after installing the .deb" >&2
      fi
    fi
    ;;
  *)
    echo "unsupported host OS for bundle.sh: $os" >&2
    exit 1
    ;;
esac
