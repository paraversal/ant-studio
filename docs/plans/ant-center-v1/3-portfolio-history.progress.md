# Phase 3 — Portfolio and history progress

Started: 2026-11-30

## Implemented

- **3.1 All-projects overview (`/`):**
  - Replaced overview columns with `Project`, `Active`, `Needs attention`, and `Last change` (`lastEventAt` on `ProjectDto`), highlighting active/last-opened project with the accent mark and keeping description/path muted under the name.
  - Added search filter by project name and path plus keyboard arrow navigation across project rows.
  - Added **Needs attention** table across active projects (up to 20 items, sorted `danger` before `warning` then title), linking directly to `/p/<slug>?node=<key>` and omitted cleanly when nothing needs attention.
  - Added **Recent** event feed (last 10 events across projects with project link, factual summary, actor, and audit time).
  - Added Q4 repository discovery (`Service::discover_projects`, `ant project discover <dir>`, and **Add from folder** UI sheet) detecting `package.json`, `Cargo.toml`, `pyproject.toml`, and `.git` while skipping existing tracked paths.
- **3.2 Unified attention rules:**
  - `Service::attention` and `ant next` now share light status-row queries (`node_status_rows` + `count_edges`) without loading node bodies or edges.
- **3.3 History:**
  - Upgraded `create_node`, `upsert_edge`, and `delete_edge` event summaries to factual text (`created <kind> <key>`, `linked <from> <kind> <to>`, `unlinked <from> <kind> <to>`).
  - Added `node_events` in store/service/IPC (`NodePanel` shows read-only **Last changes**, latest 5 events).
  - Added **Recent** button/sheet on `/p/[slug]` showing project-level events (survives node deletions).
- **3.4 Global command palette (`⌘K`):**
  - Dynamically populates loaded projects (`Project · name`), current project nodes (`Node · title · kind` jumping to `/p/<slug>?node=<key>`), and main actions (`New project`, `New node`, `Edit kinds`, `Go to all projects`, `Open settings`) from in-memory state (`paletteContext`) with zero extra network queries.
  - Guarded `⌘0` so it does nothing outside graph view, and handled stale `?node=<key>` parameters with a toast and graph refresh.
- **3.5 Scale & edge cases:**
  - Removed node-body and full-edge fetches from `projects_list` and `attention_list`.
  - Wrapped long node titles in list view and history rows cleanly.

## Checks

- `bun run check:layers`: passed (`layers ok`)
- `bun run check`: passed (`svelte-check found 0 errors and 0 warnings`)
- `bun run test`: passed (`6 test files`, `78 tests passed`)
- `bun run build`: passed
- `bun run lint`: passed
- `cargo test --workspace --exclude kit-ipc`: passed (all workspace crates except `kit-ipc` TCP test excluded in sandbox; 37 tests passed)
- `ant doctor --json` & `ant project discover`: passed (`integrity: "ok"`, existing projects skipped)
- Visual verification (`gate-p3`): verified by user and marked `passed` (`kit doctor`: unavailable on sandbox PATH)
