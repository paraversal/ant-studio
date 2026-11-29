# Ant Studio

A local development center for one person's apps. Every project gets a typed, directed
graph of milestones, gates, spikes, tasks, decisions, releases and notes. The window and
the `ant` CLI read and write the same SQLite database.

There are **no deadlines** in Ant Studio: no start or due dates, no calendar and no
overdue state. Nodes have a kind, a status, a body and optional graph position; directed
edges carry the dependency story. Audit timestamps are recorded, not scheduled.

The window opens on all projects and each project gets a graph workspace: a dependency
cascade with the release as the sink, a complete list alternative, a node inspector, a
kinds editor and client-side filters. A CLI write reloads an open graph without losing a
draft.

## Run

```sh
bun install
bun run dev          # Tauri window
bun run dev:browser  # bridge plus Vite, in a browser
bun run verify       # the gate
```

The data directory is `~/Library/Application Support/ant-center` on macOS; set
`ANT_CENTER_DATA_DIR` to use another directory. The database is `ant.db`; `bun run
dev:browser` uses `.dev-data/` so UI work does not touch the real graph.

## CLI

```sh
cargo build -p ant-center-cli
ant init --name "Lancelot"
ant node set v2-schema --kind milestone --title "v2 schema" --status active
ant edge add export-json v2-schema --kind depends-on
ant next --json
```

See [`docs/CLI.md`](docs/CLI.md) for the commands and envelope, and
[`docs/MODEL.md`](docs/MODEL.md) for the graph. `ant --agent-help` is the contract an agent
loads first.

## Docs

- [`BRIEF.md`](BRIEF.md) — what this is and what it is not.
- [`docs/design/`](docs/design/) — the look, the principles and the exploration.
- [`docs/plans/ant-center-v1/`](docs/plans/ant-center-v1/) — the build plan and decisions.
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — what was chosen and why.

`app/src/lib/kit/`, `crates/kit-*`, `docs/design/principles/` and the copied token files
are library code from kit. Fix them in kit and run `kit update`; do not edit them here.
