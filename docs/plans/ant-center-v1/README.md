# ant-center-v1 — Ant Studio, a development center for every app

Status: phase 2 implemented, visual check pending · phase 3 follows · Written: 2026-11-29 · Built with kit 1.1.0 (`tauri-svelte`)

UI exploration: `ui.fig` (local, ignored), pages `01–06`; the dependency flow is page 06.
The directions, component shortlist and lint notes are in
[docs/design/exploration.md](../../design/exploration.md).

## What this plan is

Ant Studio is a local desktop app for keeping the development of every app in one place.
Each project gets its own graph of work: milestones, gates, spikes, tasks, decisions,
releases, and any other kind that project needs. The kinds and their statuses are data,
not code. A native `ant` command on PATH reads and writes the same database, so an agent
can update a graph from a terminal while the window is open.

The kit app is bootstrapped. Core graph types, the SQLite store, the service, the `ant` CLI
and the project list are in place; the graph workspace is phase 2. The local design file
`ui.fig` is ignored. The template's `items` example is gone.

This plan does not port an existing app onto kit, and it does not change kit or a sibling
repo.

## The problem it answers

| The problem | The answer |
| --- | --- |
| Every app uses a slightly different development system. | Kinds, statuses and edge kinds belong to the project. A seeded development preset makes the first graph quick, and every part of it can be edited. |
| Parts of development depend on each other. | Typed, directed edges and a dependency flow. The graph is the only source; no deadlines or calendar. |
| Context is spread across apps, terminals and notes. | One portfolio screen across projects, one graph per project, one CLI. |
| Agents need to record work without a browser. | `ant` is a native executable with a stable JSON contract and its own agent instructions. |
| The graph must stay trustworthy while two writers use it. | One SQLite file in WAL mode, one set of use cases, and a version check that reloads the window after a CLI write. |

## Definition of done

- The app opens from a fresh checkout and a fresh data directory. `bun run verify` and
  `kit doctor` pass.
- A person can make a project, edit its kinds, build a graph, link nodes, drag them,
  restart, and find the graph unchanged.
- A person can see every project on one screen, with what needs attention in each.
- The `ant` executable is on PATH. It works from inside any project directory, returns
  machine-readable JSON, and writes the same database as the window.
- An agent can read `ant --agent-help` and `ant schema --json` and complete a tracking
  task without reading the source.
- A CLI write shows up in an open window, and an app write is visible to the CLI, without
  a restart.
- Light and dark, keyboard use, reduced motion, and the kit design checklist are checked
  in the running app.
- A bundled app and an installed CLI work together on a clean data directory.

## Shape

```mermaid
flowchart LR
    UI["Svelte window"] --> IPC["Tauri commands"]
    IPC --> SVC["service: use cases, DTOs, events"]
    CLI["ant CLI"] --> SVC
    SVC --> STORE["store: SQL, migrations, WAL"]
    STORE --> DB[("ant.db")]
    UI -. "poll data_version" .-> IPC
```

The app and the CLI are two front ends over the same Rust use cases. Neither owns a second
copy of the schema or the validation rules.

```
┌────────────────┬──────────────────────────────────────────────┬────────────────────┐
│ All projects   │ Lancelot                    Graph · List  │ Node               │
│ ● ant-center   │ + Node  Link  Tidy  Search  Kinds            │ Title              │
│ ○ lancelot     │                                              │ Kind / Status      │
│ ○ weasel       │                 graph canvas                 │ Status             │
│                │                                              │ Body               │
│ Settings       │                                              │ Edges              │
└────────────────┴──────────────────────────────────────────────┴────────────────────┘
```

The graph is the main view. The list is the accessible, sortable equivalent. The right
panel is where a node is read and edited. There is no date or deadline column.

## Data model in brief

| Table | Holds | Key rule |
| --- | --- | --- |
| `projects` | apps being tracked | `slug` is unique and stable |
| `node_kinds` | per-project node types | `slug` is unique in its project; statuses live here |
| `edge_kinds` | per-project link types | label, inverse label, solid or dashed |
| `nodes` | work items | `key` is unique in its project; status must belong to its kind |
| `edges` | typed, directed links | both ends are in the same project; no self-loops |
| `events` | append-only change log | actor, entity, action, short summary |
| `schema_migrations` | applied migrations | forward only |

The default project preset contains `phase`, `milestone`, `gate`, `spike`, `task`,
`decision`, `release` and `note`, linked by `contains`, `blocks`, `depends-on`, `validates`,
`informs`, `supersedes` and `relates-to`. The preset is a starting point; a project can
change it.

## CLI in brief

`ant` is a Rust binary in the app's workspace. It opens the same data directory as the app.

| Group | Commands |
| --- | --- |
| set up | `ant init`, `ant path`, `ant open` |
| projects | `ant project list`, `show`, `add`, `update`, `archive`, `rm` |
| kinds | `ant kind …`, `ant edge-kind …` |
| graph | `ant node …`, `ant edge …`, `ant graph` |
| read | `ant status`, `ant next`, `ant log`, `ant doctor` |
| agents | `ant --agent-help`, `ant schema --json` |
| portability | `ant export`, `ant import`, `ant backup` |

Every read and write accepts `--json`, with one stable envelope and documented exit codes.
See [phase 1](1-model-store-cli.md) for the contract.

## Phases

| # | Phase | Builds | Depends on | Size |
| - | ----- | ------ | ---------- | ---- |
| 0 | [Brief and bootstrap](0-brief-and-bootstrap.md) | The kit app in this repo, the brief, the design files, the pinned names | none | 0.5–1 d |
| 1 | [Model, store and CLI](1-model-store-cli.md) | Graph schema, core types, store, service, `ant`, PATH install, a minimal project list | 0 | 3–4 d |
| 2 | [Graph workspace](2-graph-workspace.md) | Project sidebar, graph canvas, node panel, kinds editor, list view, live reload, keyboard | 1 | 5–7 d |
| 3 | [Portfolio and history](3-portfolio-history.md) | All-projects overview, attention, history, global navigation | 2 | 2–3 d |
| 4 | [Agent workflow and release](4-agent-release.md) | Agent skill, export/import, backups, install, bundle, acceptance run | 3 | 2–3 d |

About 13–18 focused days. Phase 1 is the only phase with no graph UI; it makes the CLI
useful before the window is finished.

## Decisions made by this plan

These were settled so execution does not stall. The user can overturn any of them before
the phase that depends on it starts. Record the answer in the app's `docs/DECISIONS.md`.

| # | Topic | Decision | Why |
| - | ----- | -------- | --- |
| D1 | Platform and template | **Tauri 2 + SvelteKit + Rust + SQLite**, from kit's `tauri-svelte` template. | Local-first, a real window, a browser dev bridge for UI work, and a Rust core the CLI can share. A PWA cannot put a native executable on PATH or open the same local database as cleanly. |
| D2 | Flexibility | **Kinds and statuses are per-project data.** The app ships a development preset, never a closed enum in the UI. | Different projects genuinely use different systems. The preset gives a project a useful shape on day one without deciding forever. |
| D3 | CLI | **A Rust binary `ant` in the app workspace**, depending on the same core, store and service crates. Not a second TypeScript implementation. | One schema, one set of validation rules, one place where events and backups happen. Agents get a real executable and no Bun runtime requirement. |
| D4 | Data directory | **`~/Library/Application Support/ant-center/ant.db`** by default; `ANT_CENTER_DATA_DIR` overrides it. The app and CLI both resolve it through one platform function. | A stable, discoverable path that both processes can find. It does not depend on the Tauri bundle identifier or on the window being open. |
| D5 | Two writers | **SQLite in WAL mode**, `busy_timeout` 5 s, foreign keys on. The app polls `PRAGMA data_version` once a second and reloads when another connection commits. | Safe concurrent reads and short writes; no file watcher, no socket, no daemon. The database is the only shared state. |
| D6 | Graph rendering | **HTML node buttons over an SVG edge layer.** A hand-written dependency DAG layout: x is rank, y is dependency depth, the release is the sink at bottom right; hard edges move down-right and soft edges may cut back dashed. Manual nudges persist; no graph library. | Accessible nodes, crisp text, no dependency, and a layout that answers “what leads to v2?” instead of scattering the graph. |
| D7 | Identity | **Integer primary keys internally. Projects use slugs, kinds use slugs, nodes use project-unique keys.** Keys and slugs are stable; titles and labels are editable. | Agents can address a node as `v1-schema` instead of an opaque UUID. Stable keys make idempotent `node set` safe. |
| D8 | Defaults | **Every project is seeded with the development preset on creation.** There is no global schema editor in v1. | A new project is useful immediately. A project that needs a different system edits or adds its own kinds. |
| D9 | Edge scope | **Edges connect nodes inside one project in v1.** Cross-project relationships are a portfolio concern, not a node edge. | Simpler invariants and a readable per-project graph. Project-level links can be added later without changing node edges. |
| D10 | Dependencies | **`clap` is the only new Rust dependency** (derive API, help and subcommands). No new frontend dependency beyond the chosen self-hosted typeface package: no d3, no graph library, no icon package. | A hand-written parser would add more code and worse help than clap. The graph is small enough to lay out and draw directly; the icons are a small inline set. |
| D11 | Machine output | **`--json` returns `{ok, data}` or `{ok:false, error}`, camelCase, on stdout.** Documented exit codes. Human output only without `--json`. | Agents get one shape to parse and no prose mixed into the stream. |
| D12 | Deadlines | **No start or due dates in v1.** Nodes carry no deadlines; `created_at`, `updated_at` and `events.at` are audit timestamps only. | A date invites scheduling and overdue semantics the user does not want. The graph tracks dependency and status; history stays factual. |
| D13 | History | **Every write records an event** with actor, entity, action and a short summary. The UI shows recent changes; a full audit/undo UI is not v1. | “What changed?” is part of tracking development. Recording it from the first write is cheap; rebuilding it later is not. |
| D14 | Data safety | **Back up the database before a migration**, on demand with `ant backup`, before a project delete and before an import that replaces data. Export is JSON. | The database is the only copy. A failed migration or a wrong replace should never be the end of it. A backup before every node edit would be noise. |
| D15 | Naming | Display name **Ant Studio**, executable **`ant`**, repo slug **`ant-center`**. | Answered 2026-11-29. The repo slug stays because kit's lock, bundle identifier and paths already point at it; the window and docs use Ant Studio. `~/.local/bin` is first on PATH here and no Apache Ant is installed. |
| D16 | Body text | **Plain text with paragraphs** in v1. No Markdown renderer, no rich text editor. | A note is a few lines of context. A renderer is a dependency and a security surface for a personal tool. |

## Open questions

Q1 is answered: the display name is **Ant Studio**; the repo slug stays `ant-center`.
The recommended answer to each remaining question is what execution uses only after the
user accepts it. Until then, the question is open.

| # | Question | Recommended answer | Ask before |
| - | -------- | ------------------ | ---------- |
| Q2 | What is the app's character, palette direction, typeface and motion level? | **D · Colony** as the leading direction: Atkinson Hyperlegible Next, cream and forest with tangerine for attention; project pills, chamber nodes, soft trails. Use the dependency cascade for the graph (release sink at bottom right, hard edges down-right); there is no time axis or date field. Borrow Index's table and attention strip and Signal Room's CLI strip. The [exploration](../../design/exploration.md) tests all four directions and the component alternatives. | Phase 0 |
| Q3 | Should the database live in Application Support, a synced folder, or a git-tracked folder? | Application Support, with JSON export for portability. Do not put a live SQLite file in iCloud or Dropbox; the WAL and lock files do not merge. | Phase 0 |
| Q4 | Should Ant Studio scan `~/Files/projects` and create a project for every app? | A one-time `ant project discover <dir>` that lists candidates and adds only the ones the user confirms. Not automatic. | Phase 3 |
| Q5 | Do you need project-to-project links in the one-stop view in v1? | No. Projects are rows; node graphs stay per project. Add project links after the per-project graph is solid. | Phase 3 |
| Q6 | Should the repo's `skills/ant` be linked into `~/.claude/skills/ant` so agents load it without being told? | Yes, after phase 4. A symlink is the user's to make; the repo only ships the skill. | Phase 4 |
| Q7 | The repo has no remote. Should phase 4 create a GitHub repo, push and enable CI/release? | Keep it local. The generated CI stays in the repo; create a remote and push only on an explicit request. | Phase 4 |

## Conventions for executing this plan

- **One phase doc = one execution run**, with `<doc>.progress.md` beside it and a branch
  `ant-center-v1/<n>-<short-name>` off `main`. Do not start a phase until the previous
  phase's “Done when” checks pass, or the user explicitly defers the phase.
- **Commit only when the user says so.** Never push, tag or open a PR unless asked. Stage
  files by name and keep the app's `kit.lock.json` in the repo.
- **The gates:** `bun run verify`, `cargo test --workspace`, `ant doctor`, `kit doctor`.
  For a UI item, also open the app with `bun run dev:browser` and look at it in light and
  dark, with full and reduced motion.
- **Read kit before UI work** and check the result against `docs/design/principles/`.
  Library files (`app/src/lib/kit/`, `crates/kit-*`, `docs/design/principles/`) are not
  edited in this repo; a fix belongs in kit.
- **Spikes first.** A spike is throwaway code that tests one risky assumption; the finding
  goes into the progress file, and the spike is reverted or replaced by a test.
- **Docs stay current.** A model change updates `docs/MODEL.md`; a CLI change updates
  `docs/CLI.md` and `ant --agent-help`; a decision updates `docs/DECISIONS.md`.
- **Names:** write `../kit` for the kit checkout and `~/…` for machine paths. No absolute
  home paths, usernames or personal data in committed files.
- **The plan is a draft.** Answer Q2–Q3 in chat or in the margins before phase 0 ends;
  the rest can run on the recommended answers until the user says otherwise.

## Out of scope

- Multi-user access, accounts, a hosted service, or syncing the database between machines.
- A Kanban board, critical-path planning, estimates, time tracking, burndown, resource
  planning, deadlines, due dates or a calendar. v1 tracks dependency and status, not
  schedules.
- Attachments, file uploads, rich text, comments, mentions, or notifications.
- GitHub, Linear, Jira or calendar integrations. Agents use the CLI; the app does not
  fetch issues.
- Cross-project node edges or a portfolio-wide graph in v1.
- Assignment, people, teams, permissions.
- An AI assistant inside the app. Agents interact through `ant`.
- Moving any existing app onto kit, editing kit, or editing a sibling repo.
- Code signing, notarisation, Mac App Store distribution, or a mobile app.

## Bootstrap note

`kit new` refuses a destination that already exists, and this repo already exists with its
`.git` and this plan. Phase 0 therefore generates the app in a temporary directory with
`--no-git --no-install`, then copies the files into this repo. The repo's `.git` and
`docs/plans/` stay in place. Do not run `kit new` in this folder directly.

Kit must be on a clean commit when the app is generated, because `kit.lock.json` points at
that commit. Do not use `--allow-dirty` for a real app.

The full sequence and its checks are in [phase 0](0-brief-and-bootstrap.md).
