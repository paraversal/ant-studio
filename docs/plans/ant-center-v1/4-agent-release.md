# Phase 4 — Agent workflow and release

Goal: an agent can use `ant` without reading the source, the data can leave and come back,
and a clean checkout can produce a working app and executable.

## 4.1 The agent contract

`ant --agent-help` and `ant schema --json` already exist from phase 1. This phase makes
them the canonical instructions and ships a skill that loads them in context.

`skills/ant/SKILL.md` in the repo:

- Frontmatter: name `ant`, description says when to use it — “track work in Ant Studio”,
  “update the development graph”, “add a milestone/gate/spike”, “what is blocked”.
- Body:
  - run `ant --agent-help` and `ant schema --json` before writing;
  - run `ant init` inside the app repo; it is idempotent and prints the project;
  - use the project's existing kinds; add a kind only when nothing fits, and mention it;
  - one node per meaningful unit; use a stable key; `node set` is the upsert;
  - update statuses instead of duplicating a node;
  - add an edge only when it names a real constraint, a real containment or a real
    evidence trail; `blocks` goes from blocker to blocked, `depends-on` from dependent to
    dependency;
  - pass `--actor` (or set `ANT_ACTOR`) and `--json`; report the keys created;
  - never mass-delete; `project rm` needs `--yes`.
- Examples in a temp project, not the user's data:
  ```sh
  ant init --name "Example"
  ant node set v1-schema --kind milestone --title "v1 schema" --status active
  ant node set spike-layout --kind spike --title "Graph layout" --status exploring
  ant node set decision-layout --kind decision --title "Layered layout" --status proposed
  ant edge add spike-layout decision-layout --kind informs --note "settles the layer pass"
  ant edge add v1-schema decision-layout --kind depends-on
  ant node status decision-layout accepted
  ```

The app's `AGENTS.md` gets a short “Tracking work in Ant Studio” section that points at
the skill and the CLI. The README gets install and first-run instructions.

The skill is not linked into `~/.claude/skills/` by the repo. Q6 asks the user to make the
symlink after this phase, as kit's skills are linked.

**Done when:** a fresh agent given only the skill and a repo completes the example without
reading Rust or Svelte; `ant --agent-help` and `docs/CLI.md` agree; `ant schema --json`
parses and includes examples.

## 4.2 Export, import and backup

- `ant backup [--out <file>]` writes a consistent SQLite copy with `VACUUM INTO`, default
  `backups/ant-<UTC>.db` in the data directory. The seven newest are kept. This is the
  same mechanism used before migrations.
- The app opens a backup automatically when the last one is more than 24 hours old; keep
  seven. It says where backups live in Settings, not in a toast every day.
- `ant export [--project <slug>] [--out <file>]` writes a versioned JSON document:
  ```json
  {
    "schemaVersion": 1,
    "exportedAt": "2026-11-29T12:00:00Z",
    "projects": [
      {
        "slug": "lancelot",
        "name": "Lancelot",
        "path": "~/projects/lancelot",
        "description": "",
        "kinds": [],
        "edgeKinds": [],
        "nodes": [],
        "edges": []
      }
    ]
  }
  ```
  Paths are written as `~/…` when they are inside the home folder; import expands a
  leading `~/` and stores other paths as given. Events are not exported; the graph is the
  portable part.
- `ant import <file> --replace --yes` replaces the current data after writing a backup. It
  refuses a newer `schemaVersion`. It replaces rows in one transaction; it must not swap
  the database file under an open window. There is no merge in v1: merging two graphs by
  key is a product decision, not an import detail.
- A round-trip test exports, imports into a fresh data directory and compares the
  normalized graphs and counts.
- Restoring a full backup is documented as stopping the app, moving `ant.db`, `ant.db-wal`
  and `ant.db-shm` aside, and copying the backup in as `ant.db`. The app never overwrites
  a database it cannot open; it reports the path and the backup.

**Done when:** export → fresh data dir → import reproduces every project, kind, node, edge
and position; an import of a newer schema is refused with the version; a backup restores
by the documented steps; the pre-migration backup is covered by a test.

## 4.3 Install the app and the executable

Root scripts:

```json
{
  "scripts": {
    "cli:build": "cargo build --release -p ant-center-cli",
    "cli:install": "bash scripts/install-cli.sh",
    "cli:uninstall": "bash scripts/install-cli.sh --uninstall"
  }
}
```

`scripts/install-cli.sh`:

- builds `ant-center-cli --release`;
- creates `~/.local/bin`;
- links `~/.local/bin/ant` to `target/release/ant` with `ln -sfn`;
- prints `command -v ant`, `ant --version` and `ant path`;
- if `~/.local/bin` is not on PATH, prints the export line and exits non-zero;
- `--uninstall` removes only the symlink if it points at this checkout.

The app is built with `bun run bundle`; the `.app` and `.dmg` land in
`target/release-dmg/`. The README says to drag the app to Applications, then run
`bun run cli:install` from the checkout. The app and CLI use the same data directory, so
the order does not matter.

`ant open`:

- tries `open -a "Ant Studio"` on macOS;
- if the app is not installed, prints the path to the bundle or `bun run dev` and exits 3;
- never starts a second copy; the app's single-instance plugin focuses the existing window.

**Done when:** a clean checkout runs `bun install`, `bun run verify`, `bun run
cli:install`, `command -v ant`, `bun run bundle`, opens the app, and both see the same
data. `ant --version` matches the app's version.

## 4.4 Acceptance run

Run this against a temporary data directory, then once against the real one with the
user's approval:

1. `ANT_CENTER_DATA_DIR=$(mktemp -d) ant init --name "Acceptance" --path "$PWD"`.
2. Create one node of every default kind. Name the open gate `gate-v1`, the passed gate
   `gate-v0`, and the blocked task `task-blocked`.
3. Link a phase → milestone (`contains`), a spike → decision (`informs`), a milestone →
   decision (`depends-on`), and `gate-v1` → milestone (`validates`).
4. `ant doctor` → 0; `ant graph --json` → expected counts; `ant next --json` →
   `task-blocked` and `gate-v1`.
5. Open the app on the same data directory; the graph matches; edit a title in the panel;
   `ant node show <key> --json` shows the new title.
6. Run `ant node status gate-v1 passed` while the window is open; the window reloads
   within 1.5 s.
7. Export to a file; import into a fresh directory; compare `ant graph --json` for the
   project.
8. Delete a node in the app; `ant doctor` still passes; the events show the deletion.
9. Light and dark, reduced motion, 1024 px; the design checklist.
10. `bun run verify`, `cargo test --workspace`, `kit doctor`, `ant doctor`.

**Done when:** every step passes, and the progress file records the versions, the data
path used and any hand check that was not possible.

## 4.5 Release

- Version `0.1.0` in the workspace; the app and CLI read the same version. Tag only on
  request.
- Update `README.md`, `AGENTS.md`, `CLAUDE.md` if the template has one, `docs/MODEL.md`,
  `docs/CLI.md`, `docs/DECISIONS.md`, `CHANGELOG.md` and `skills/ant/SKILL.md`.
- The generated CI stays. It runs the same checks in parts: frontend check/lint/test/build,
  Rust fmt/clippy/test/layers, bindings freshness and the macOS bundle. It does not install
  kit, so `kit doctor` remains a local gate; `cargo test --workspace` picks up the CLI
  crate. Do not push, create a remote or enable a release workflow without the user's
  explicit request (Q7).
- The icon is the user's: replace `assets/icon.png` and run `bun run icon`. Until then the
  template icon is a placeholder, not a finished app.
- The first release is unsigned and ad hoc signed, like the other apps. No notarisation.

**Done when:** the docs describe what the app does now, not what the plan hoped; the
version is consistent; the bundle and installed CLI pass the acceptance run; the user has
the icon and remote decisions in front of them.

## Later (not this plan)

- Project-to-project links in the portfolio.
- A board/kanban lens, if the status model proves it would help.
- Tags, custom fields, attachments and links to issues.
- Cross-machine sync; a live SQLite file in a synced folder is not a safe design.
- Notifications, reminders and a menu bar extra.
- Import from GitHub issues or Linear.
- Undo and a full history/restore screen.
- A mobile viewer.

## Done when

- An agent can track a repo from the skill alone.
- Export/import and backup are tested, and the restore steps are documented.
- A clean checkout installs the app and `ant`, and both share one database.
- The acceptance run passes on a temporary directory and on the real one.
- `bun run verify`, `cargo test --workspace`, `kit doctor` and `ant doctor` pass.

## Risks

| Risk | Mitigation |
| --- | --- |
| The skill drifts from the CLI | `docs/CLI.md`, `ant --agent-help` and the skill are edited in one change; `ant schema --json` is the machine source. |
| An import overwrites real data | `--replace` requires `--yes`, backs up first and refuses a newer schema. There is no merge. |
| The CLI on PATH is stale after an update | `ant --version` and `ant doctor` print the binary path and schema version; `bun run cli:install` rebuilds. A database newer than the binary is refused. |
| The app and CLI disagree on the data directory | One platform function and one env override; phase 1 tests both. The README prints `ant path`. |
| Release work swallows the app | The app is usable from phase 2. Phase 4 is packaging and proof, not a rewrite. |
