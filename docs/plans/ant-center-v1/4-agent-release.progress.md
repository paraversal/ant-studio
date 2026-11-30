# Phase 4 — Agent workflow and release progress

Started: 2026-11-30
App & CLI version: `0.1.0` (`Cargo.toml`, `app/src-tauri/tauri.conf.json`, `ant-center-cli 0.1.0`)

## Implemented

- **4.1 The agent contract (`skills/ant/SKILL.md`):**
  - Created `skills/ant/SKILL.md` covering `ant --agent-help`, `ant schema --json`, `ant init`, existing-kind preference, `ant node set` idempotency, directional edges (`blocks`, `depends-on`, `contains`), `--actor`/`ANT_ACTOR`, `--json`, no deadlines, and temporary `ANT_CENTER_DATA_DIR` examples.
  - Updated `AGENTS.md`, `README.md`, `docs/CLI.md`, `ant --agent-help`, and `ant schema --json` so docs and CLI schema match.
- **4.2 Export, import, and backup:**
  - Added UTC backup naming (`backups/ant-<UTC>.db`), keeping the 7 newest copies across pre-migration backups (`Store`), project delete, `ant import`, `ant backup`, and Tauri app startup auto-backups.
  - Added automatic 24-hour backup creation on desktop launch (`AppState::open`) without daily toasts, plus a **Backups** section in `/settings` displaying folder path, database path, latest backup timestamp, restore steps, and **Back up now** (`backups_info` & `backup_create` IPC commands).
  - Improved unreadable/newer-schema database errors to report the `ant.db` and `backups/` paths without overwriting `ant.db`.
  - Added `ant export [--project <slug>] [--out <file>]` (`schemaVersion: 1`, `~/` home-folder path contraction/expansion, zero events) and `ant import <file> --replace --yes` (upfront validation, schema version check, pre-import backup, single-transaction replace so an open window reloads via `PRAGMA data_version`).
  - Covered UTC timestamps, export/import round-trip, `schemaVersion` refusal, 24h auto-backup intervals, pre-migration backup creation, 7-file retention pruning, and newer-schema database refusal with unit tests.
- **4.3 Install scripts, `ant open`, and bundle:**
  - Added `scripts/install-cli.sh` (`bun run cli:install`, `bun run cli:uninstall`, `bun run cli:build`) linking `~/.local/bin/ant` to `target/release/ant`.
  - Added `ant open` (calls `open -a "Ant Studio"` on macOS; exits `3` with bundle/dev guidance if not installed).
  - Updated `CHANGELOG.md`, `README.md`, `docs/MODEL.md`, and `docs/CLI.md` to version `0.1.0`.

## Acceptance run & packaging checks

- Installed CLI (`bun run cli:install`):
  - `command -v ant` -> `~/.local/bin/ant`
  - `ant --version` -> `ant-center-cli 0.1.0`
  - `ant path` -> `~/Library/Application Support/ant-center` (`ant.db`)
- CLI acceptance steps 1–4 & 7 against isolated temp `ANT_CENTER_DATA_DIR` (`mktemp -d`):
  - `ant init --name "Acceptance"`, all 8 default kinds (`phase`, `milestone`, `gate`, `spike`, `task`, `decision`, `release`, `note`), and directed edges (`contains`, `informs`, `depends-on`, `validates`) passed.
  - `ant doctor --json` returned `integrity: "ok"`, `ok: true`; `ant next --json` returned `task-blocked` and `gate-v1`.
  - `ant backup`, `ant export`, and `ant import --replace --yes` into a second fresh `mktemp -d` directory reproduced all 9 nodes (including positions), 4 edges (with notes), and kinds cleanly.
  - `ant open --json` exited `3` (`notFound`) pointing at `target/universal-apple-darwin/release/bundle/macos/Ant Studio.app`.
- Universal macOS bundle (`bun run bundle`):
  - Regenerated `app/src-tauri/icons/` from the updated `assets/icon.png`, built and ad hoc signed `target/universal-apple-darwin/release/bundle/macos/Ant Studio.app`, and built `target/release-dmg/ant-center-0.1.0.dmg` (sha256 `771a635faffc01cf4320de4b5756d4207ef3c50f253dfeec87122e7425d02065`).
  - Re-ran `bun run verify` after icon generation: all layers, frontend (`svelte-check`, Prettier, Vitest), Rust (`fmt`, `clippy`, workspace tests), `kit doctor`, and `kit lint` checks passed.
- Interactive checks & Q6:
  - Embedded `webview_browser` automation reported `ISOLATED_WORLD_UNAVAILABLE`, so interactive UI/native `.app` review was completed by the user (`gate-p4` marked `passed`, `phase-4` marked `done`).
  - Linked `skills/ant` into `~/.claude/skills/ant` (`q6-link-skill` marked `accepted`).
