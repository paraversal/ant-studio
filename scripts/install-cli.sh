#!/usr/bin/env bash
# Build and install the `ant` CLI symlink into ~/.local/bin.
#
#   scripts/install-cli.sh             build release binary and symlink ~/.local/bin/ant
#   scripts/install-cli.sh --uninstall remove ~/.local/bin/ant if it points to this checkout
set -euo pipefail
cd "$(dirname "$0")/.."

repo_root="$(pwd -P)"
release_bin="$repo_root/target/release/ant"
bin_dir="$HOME/.local/bin"
dest="$bin_dir/ant"

uninstall=false
for arg in "$@"; do
  case "$arg" in
    --uninstall) uninstall=true ;;
    *)
      echo "unknown option: $arg (use --uninstall)" >&2
      exit 2
      ;;
  esac
done

if $uninstall; then
  if [ -L "$dest" ]; then
    target="$(readlink "$dest")"
    case "$target" in
      "$repo_root/target/release/ant"|"$repo_root/target/debug/ant")
        rm "$dest"
        echo "removed $dest -> $target"
        ;;
      *)
        echo "kept $dest (points elsewhere: $target)"
        ;;
    esac
  else
    echo "no symlink at $dest"
  fi
  exit 0
fi

cargo build --release -p ant-center-cli
[ -x "$release_bin" ] || { echo "missing built binary at $release_bin" >&2; exit 1; }

mkdir -p "$bin_dir"
ln -sfn "$release_bin" "$dest"

if ! command -v ant >/dev/null 2>&1 || [[ ":$PATH:" != *":$bin_dir:"* ]]; then
  echo "linked $dest -> $release_bin"
  echo "add ~/.local/bin to PATH to use ant from anywhere:"
  echo '  export PATH="$HOME/.local/bin:$PATH"'
  exit 1
fi

command -v ant
ant --version
ant path
