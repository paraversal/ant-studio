# Ant Studio

A local development center for one person's apps, running on **macOS and Linux**. Every project gets a typed, directed graph of phases, milestones, gates, spikes, tasks, decisions, releases and notes. The window and the `ant` CLI read and write the same SQLite database.

There are **no deadlines** in Ant Studio: no start or due dates, no calendar and no
overdue state. Nodes have a kind, a status, a body and optional graph position; directed
edges carry the dependency story. Audit timestamps are recorded, not scheduled.

The window opens on the portfolio overview — active and attention counts, **Needs
attention**, **Recent** activity across projects, and **Add from folder** — and each
project opens into a graph workspace: Phase Panes (`contains`), a folded cascade layout or
free drag layout, a complete list alternative, a node inspector with **Last changes**, a
kinds editor, client-side filters and a global `⌘K` / `Ctrl+K` palette. A CLI write reloads an open
graph within 1.5 s without losing a dirty draft.

![Dark mode graph with node inspector and dependency links](docs/screenshots/graph-dark-inspector.png)

## Install and first run

Build the desktop bundle for your host OS (`target/release-dmg/` on macOS; `target/release-linux/` on Linux) and install the `ant` executable (`~/.local/bin/ant`):

```sh
bun install
bun run bundle       # macOS: .app/.dmg; Linux: .deb/.AppImage
bun run cli:install  # builds release `ant` and links ~/.local/bin/ant
```

- **macOS:** Drag **Ant Studio.app** from the mounted `.dmg` (or `target/universal-apple-darwin/release/bundle/macos/Ant Studio.app`) into `/Applications`, then open it or run `ant open`.
- **Linux:** Install the `.deb` with `sudo dpkg -i target/release-linux/ant-center-*-linux-*.deb` or install the AppImage with `bun run bundle -- --install` (`~/.local/bin/ant-center`), then launch it or run `ant open`. On Linux, Tauri builds require the WebKitGTK system packages (`libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libxdo-dev`).

Because the app and CLI use the same data directory, install order does not matter.

To remove the CLI symlink later:

```sh
bun run cli:uninstall
```

## Development

```sh
bun install
bun run dev          # Tauri window
bun run dev:browser  # bridge plus Vite, in a browser
bun run verify       # the gate
```

The data directory is `~/Library/Application Support/ant-center` on macOS, or `$XDG_DATA_HOME/ant-center` (`~/.local/share/ant-center`) on Linux; set `ANT_CENTER_DATA_DIR` to use another directory. Run `ant path` to print the active folder and database path. `bun run dev:browser` uses `.dev-data/` so UI work does not touch the real graph.

To seed large invented demo projects into an isolated directory or regenerate the README screenshots:

```sh
bun run seed:demo    # populates .demo-data/ (override with ANT_CENTER_DATA_DIR)
bun run screenshots  # captures docs/screenshots/*.png via headless Chromium
```

## CLI

```sh
ant init --name "Lancelot"
ant node set v1-schema --kind milestone --title "v1 schema" --status active
ant edge add export-json v1-schema --kind depends-on
ant next --json
ant backup
ant export --out ant-export.json
ant import ant-export.json --replace --yes
```

See [`docs/CLI.md`](docs/CLI.md) for commands and JSON envelopes,
[`docs/MODEL.md`](docs/MODEL.md) for the graph model and backups/restore, and
[`skills/ant/SKILL.md`](skills/ant/SKILL.md) for the agent workflow. `ant --agent-help`
and `ant schema --json` are the machine contract an agent loads first.

## Backups and restore

The app automatically writes a SQLite snapshot under `backups/` (`ant-<UTC>.db`, keeping
the 7 newest) whenever the latest backup is older than 24 hours, before schema
migrations, before deleting a project, before `ant import`, or on `ant backup`. Check
**Settings** in the app to see the exact backups directory.

To restore from a backup file:

1. Quit **Ant Studio** completely.
2. Move `ant.db`, `ant.db-wal`, and `ant.db-shm` aside in the data directory.
3. Copy the chosen `backups/ant-<UTC>.db` file to `ant.db` and reopen **Ant Studio**.

## Docs

- [`BRIEF.md`](BRIEF.md) — what this is and what it is not.
- [`docs/design/`](docs/design/) — the look, the principles and the exploration.
- [`docs/plans/ant-center-v1/`](docs/plans/ant-center-v1/) — the build plan and decisions.
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — what was chosen and why.
- [`CHANGELOG.md`](CHANGELOG.md) — release notes.

`app/src/lib/kit/`, `crates/kit-*`, `docs/design/principles/` and the copied token files
are library code from kit. Fix them in kit and run `kit update`; do not edit them here.
