# Decisions

| # | Decision | Why | Who |
| --- | --- | --- | --- |
| D1 | Tauri 2 + SvelteKit + Rust + SQLite, from kit's `tauri-svelte` template. | Local-first desktop window, a browser dev bridge, and one Rust core shared by the app and the CLI. | plan |
| D2 | The dev bridge runs the same service for a plain browser. | Screenshots and UI work do not need the native window. | template |
| D3 | Settings are a small JSON file written atomically. | Appearance and motion do not need a database table. | template |
| D4 | Data lives in `~/Library/Application Support/ant-center/ant.db` by default; `ANT_CENTER_DATA_DIR` overrides it. The app and CLI call one platform function. | Both processes find the same file without guessing the Tauri bundle identifier. | plan |
| D5 | SQLite in WAL, `busy_timeout` 5 s, foreign keys on. The app polls `PRAGMA data_version` once a second. | Short writes from two front ends; no daemon or file watcher. | plan |
| D6 | The graph uses a dependency DAG layout: `x` is rank, `y` is dependency depth, the selected release is the sink at the bottom right, hard edges move down-right, soft edges may cut back dashed. No time axis. | It answers “what leads to v2?” without implying a schedule. | plan |
| D7 | Integer ids internally; projects use slugs, kinds use slugs, nodes use project-unique keys. | Agents address `v2-schema`, not an opaque uuid. Keys are stable. | plan |
| D8 | Every project is seeded with the development preset. No global schema editor. | A project is useful on day one; a project can edit or add kinds. | plan |
| D9 | Edges connect nodes inside one project. | Simple invariants and a readable per-project graph. | plan |
| D10 | `clap` **4.6.10** is the only new Rust dependency. No graph, icon or date library. | One parser with good help; the graph and icons are hand-drawn; there are no dates. | implementation |
| D11 | `--json` returns one `{ok,data}` or `{ok:false,error}` object on stdout. | One shape for agents and no prose in the stream. | plan |
| D12 | **No deadlines.** Nodes have no start or due dates; there is no calendar, timeline or overdue state. `created_at`, `updated_at` and `events.at` are audit timestamps only. | The user asked for a graph of development, not a scheduler. | user, 2026-11-29 |
| D13 | Every write records an event with actor, entity, action and a short summary. Latest changes are shown; there is no audit/undo UI. | “What changed?” belongs to tracking; a full audit product does not. | plan |
| D14 | Back up with `VACUUM INTO` before a migration, a project delete or an import. | The database is the only copy. Node edits do not create a backup each time. | plan |
| D15 | Display name **Ant Studio**, binary **`ant`**, repo slug **`ant-center`**, bundle id `io.github.paraversal.ant-center`. | The repo and kit lock already use the slug; the window and docs use the display name. | plan + user |
| D16 | Body text is plain text with paragraphs; no Markdown renderer. | A note is a few lines of context; a renderer is a dependency and a security surface. | plan |
| D17 | The first app surface is a project list with active and attention counts. The graph workspace is phase 2. | The CLI and the data model should be trustworthy before the canvas. | plan |
| D18 | The built-in **Colony** theme is the default; an external theme is an explicit choice. | The app must look like itself on first run; following the desktop theme is available but not the identity. | plan + user |
| D19 | Flow layout uses two hard-edge ranks (longest path from a source and to a sink), with strongly connected components collapsed; no force simulation. | Every hard edge moves down and right, the selected release is the sink, and cycles still draw. Free is the manual fallback. | plan |
| D20 | Graph nodes are real buttons and the list view is the complete equivalent; edges are read through the inspector, not focus stops. | The canvas is usable with a keyboard and a screen reader without a second data model. | plan |
