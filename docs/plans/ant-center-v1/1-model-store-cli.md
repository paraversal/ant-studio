# Phase 1 — Model, store and `ant`

Goal: the graph exists, `ant` can build and read it, and the window can show the projects
`ant` made. The graph canvas waits for phase 2.

Phase 1 removes the template's `items` example. By the end, no table, command, route or
test refers to `items`.

## 1.1 Replace the example feature

The template ships a working example: `items` in `migrations/0001_init.sql`, use cases in
`crates/kitapp-service`, commands in `app/src-tauri/src/commands.rs`, `app/src/lib/ipc/api.ts`,
and the `/items` route. Replace it; do not keep it “for reference”.

- Replace `0001_init.sql` with the graph schema. Use a new database file, `ant.db`, so an
  old example `data.db` is simply ignored. No released data exists yet.
- Delete the `items` commands, DTOs, store methods, tests, route and layout references.
- Rename the app's crates and service types from `kitapp` to `ant_center` (the template
  already did this in file contents; check the names).
- Remove the example's `/items` command palette entries, sidebar item and file-drop
  handler. Replace them with the minimal project surface in 1.7.
- Remove or replace the `seed-demo` and `dev:demo` scripts; they seed the example table.
  Phase 2 may add a small invented project seed for `.dev-data`, but nothing in the app
  may depend on the example.
- Leave the kit library files (`app/src/lib/kit/`, `crates/kit-*`,
  `docs/design/principles/`) alone.

**Done when:** `rg 'items'` has no hits in app-owned Rust or Svelte code except the kit
library or a history note; `bun run verify` passes.

## 1.2 Core types and defaults

`crates/ant-center-core` owns the domain and has no I/O, SQLite, Tauri, Specta or service
dependency.

Types:

- `Project`, `NodeKind`, `EdgeKind`, `Node`, `Edge`, `Event`.
- `Status { id, label, tone }`, `Tone { Neutral, Active, Warning, Danger, Done }`.
- `EdgeStyle { Solid, Dashed }`.
- Newtypes for `Slug`, `NodeKey`, `StatusId` with validation.

Validation rules:

- Slug: lowercase letters, digits and hyphens, starts with a letter, no leading/trailing
  hyphen, no doubled hyphen, 1–40 characters.
- Node key: same shape as a slug; unique within its project.
- Title: 1–200 characters after trimming.
- Body: at most 20,000 characters; newlines preserved.
- A node's status must be one of its kind's statuses.
- A kind has at least one status and a default status that exists.
- `x` and `y` are finite when present.
- Edges: `from != to`; both nodes in the project; kind in the project.

Default preset in `defaults.rs`, with a test that every default kind's default status
exists and every status has a unique id.

### Default node kinds

| Slug | Label | Icon name | Statuses (`id`:tone) | Default |
| --- | --- | --- | --- | --- |
| `phase` | Phase | `layers` | `planned`:neutral, `active`:active, `done`:done | `planned` |
| `milestone` | Milestone | `flag` | `planned`:neutral, `active`:active, `done`:done, `missed`:danger | `planned` |
| `gate` | Gate | `shield-check` | `open`:warning, `passed`:done, `failed`:danger | `open` |
| `spike` | Spike | `flask-conical` | `question`:neutral, `exploring`:active, `answered`:done, `abandoned`:neutral | `question` |
| `task` | Task | `list-checks` | `todo`:neutral, `doing`:active, `blocked`:danger, `done`:done | `todo` |
| `decision` | Decision | `scale` | `proposed`:neutral, `accepted`:done, `rejected`:neutral, `superseded`:neutral | `proposed` |
| `release` | Release | `package` | `planned`:neutral, `building`:active, `shipped`:done, `pulled`:danger | `planned` |
| `note` | Note | `sticky-note` | `open`:neutral, `archived`:neutral | `open` |

A status tone does one job: `warning` and `danger` raise a node into “needs attention”;
`active` is work in progress; `done` is finished; `neutral` is everything else. The app
never hard-codes the kind slug `gate` to decide what needs attention.

The icon names are data. The app draws a small curated inline SVG mark for each name;
there is no icon package and no request at run time. An unknown name draws the fallback
mark. The names match Lucide's vocabulary so a future export or a hand-written graph can
use familiar names, but the app only draws the marks it ships.

### Default edge kinds

| Slug | Label | Inverse label | Style |
| --- | --- | --- | --- |
| `contains` | contains | part of | solid |
| `blocks` | blocks | blocked by | solid |
| `depends-on` | depends on | required by | solid |
| `validates` | validates | validated by | dashed |
| `informs` | informs | informed by | dashed |
| `supersedes` | supersedes | superseded by | dashed |
| `relates-to` | relates to | relates to | dashed |

Direction is `from → to`. `blocks` goes from the blocker to what it blocks;
`depends-on` goes from the dependent to what it needs. The CLI docs and agent help must
state this with examples.

**Done when:** core tests cover every rule above, including a status that does not belong
to its kind and a self-loop.

## 1.3 The schema

One migration file, `migrations/0001_init.sql`, forward-only and embedded at compile time.
The store opens `ant.db`, sets `foreign_keys = ON`, `journal_mode = WAL` and
`busy_timeout = 5000`.

| Table | Columns | Notes |
| --- | --- | --- |
| `projects` | `id`, `slug`, `name`, `path`, `description`, `created_at`, `updated_at`, `archived_at` | `slug` unique; `path` optional but unique when present |
| `node_kinds` | `id`, `project_id`, `slug`, `label`, `icon`, `statuses` (JSON), `default_status`, `position`, `created_at`, `updated_at` | unique `(project_id, slug)`; FK cascades from project |
| `edge_kinds` | `id`, `project_id`, `slug`, `label`, `inverse_label`, `style`, `position`, `created_at`, `updated_at` | unique `(project_id, slug)`; FK cascades from project |
| `nodes` | `id`, `project_id`, `kind_id`, `key`, `title`, `body`, `status`, `x`, `y`, `created_at`, `updated_at` | unique `(project_id, key)`; FK cascades from project |
| `edges` | `id`, `project_id`, `kind_id`, `from_node_id`, `to_node_id`, `note`, `created_at`, `updated_at` | unique `(project_id, from_node_id, to_node_id, kind_id)`; FKs cascade |
| `events` | `id`, `at`, `actor`, `project_id`, `entity`, `entity_id`, `action`, `summary` | no FK; history outlives a deleted row |
| `schema_migrations` | `version` | applied migrations |

Use `STRICT` tables. Timestamps are integer milliseconds from the existing `Clock` trait.
Statuses are a JSON array of `{id,label,tone}` so the kind and its statuses are one row.
Indexes: `nodes(project_id, kind_id, status)`, `edges(project_id, from_node_id)`,
`edges(project_id, to_node_id)`, `events(project_id, at DESC)`.

Deletion:

- Project delete cascades kinds, nodes and edges. It requires `--yes` in the CLI and a
  confirmation in the app.
- Node delete cascades its edges.
- Kind delete is refused while any node or edge uses it.
- Edge kind delete is refused while any edge uses it.

Migrations:

- Before applying a migration to an existing non-empty database, write a copy with
  `VACUUM INTO` to `backups/ant-<UTC>.db`; keep the seven newest backups.
- A failed migration leaves the database as it was; the error names the backup.
- `schema_migrations` records the version; a newer database than the binary supports is
  refused with a message to update the app/CLI.

**Done when:** store tests cover create/list/update/delete, cascade rules, in-use kind
refusal, same-project edge enforcement, migration backup, `PRAGMA data_version` and a
round trip through close/reopen.

### One data directory

`crates/ant-center-platform` gets `data_dir() -> PathBuf`:

- `ANT_CENTER_DATA_DIR` when set;
- macOS: `~/Library/Application Support/ant-center`;
- other platforms: the standard per-user data directory under `ant-center`.

The Tauri state module and the CLI both call it. Do not use Tauri's `app_data_dir()` for
the database; it appends the bundle identifier, and the CLI should not have to guess that.
The app's log directory stays Tauri's.

Update `scripts/dev-browser.ts` and the root dev scripts from `KITAPP_DATA_DIR` to
`ANT_CENTER_DATA_DIR` (the template's rename may have done the prefix already; check).
The dev bridge keeps `.dev-data/`, so UI work does not touch the real graph.

**Done when:** app and CLI open the same `ant.db` from the default path; setting
`ANT_CENTER_DATA_DIR` moves both; a test asserts the platform function uses the override.

## 1.4 Service and DTOs

`crates/ant-center-service` holds the use cases. Commands in `app/src-tauri/src/commands.rs`
are thin wrappers; the browser bridge dispatches the same names.

DTOs (camelCase, Specta types for the app, serde for the CLI):

- `ProjectDto { id, slug, name, path, description, archivedAt, counts }`
- `KindDto { id, slug, label, icon, statuses: StatusDto[], defaultStatus }`
- `EdgeKindDto { id, slug, label, inverseLabel, style }`
- `NodeDto { id, key, kindId, kindSlug, title, body, status, x, y, updatedAt }`
- `EdgeDto { id, kindId, kindSlug, fromKey, toKey, note }`
- `GraphDto { project: ProjectDto, kinds: KindDto[], edgeKinds: EdgeKindDto[], nodes: NodeDto[], edges: EdgeDto[], version }`
- `ProjectSummaryDto { slug, name, path, active, attention, lastChangeAt }`
- `EventDto { id, at, actor, entity, entityId, action, summary }`

Use cases:

- projects: list, get, create (seed defaults in one transaction), update, archive,
  delete;
- kinds: list, create, update, delete;
- nodes: list with filters, get with edges, create, update, delete, set position;
- edges: list, create/upsert note, delete;
- graph: one project, full DTO, version;
- summaries: project list with counts, attention;
- events: recent, per project, per node;
- `db_version` — `PRAGMA data_version` from the store;
- export/import and backup can wait for phase 4, except the pre-migration backup.

Every write takes an actor (`app`, `cli`, or `agent:<name>`) and records an event in the
same transaction. Every write is one transaction. `set_position` is a small write;
`create`/`update` validate before writing.

Project resolution for the CLI lives in the service or CLI: explicit `--project` first,
then `ANT_PROJECT`, then the longest project path that contains the current directory,
then the only project if there is exactly one. Otherwise error with the list of projects.

**Done when:** service tests cover a create → node → edge → graph round trip, an event for
each write, attention counts from tones, and project resolution from a nested directory.

## 1.5 `ant`

Add `crates/ant-center-cli` with a `[[bin]] name = "ant"`. It depends on core, store and
service. Extend `scripts/check-layers.sh` so the CLI is checked against `tauri` and
`rusqlite` (it should use the store, not open SQLite itself). `clap` (derive) is the only
new Rust dependency; record its version in `docs/DECISIONS.md` when added.

Global flags: `--json`, `--project <slug>`, `--data-dir <dir>`, `--actor <name>`,
`--version`, `--help`.

| Command | Purpose |
| --- | --- |
| `ant init [--slug] [--name] [--path]` | create the project for the current repo, or print the existing one; seed kinds |
| `ant project list/show/add/update/archive/rm` | projects; `rm` needs `--yes` and backs up first |
| `ant kind list/add/update/rm` | node kinds; statuses use `id:tone` |
| `ant edge-kind list/add/update/rm` | edge kinds; label, inverse label, solid/dashed |
| `ant node list/show/add/set/status/rm` | nodes; `set` is an idempotent upsert |
| `ant edge add/rm/list` | directed links; `add` updates the note if the link exists |
| `ant graph` | the whole project graph as JSON |
| `ant status` | current project, counts and attention |
| `ant next` | nodes whose status tone is warning or danger |
| `ant log [--limit]` | events |
| `ant doctor` | dangling edges, unknown statuses, cross-project links, duplicate keys, integrity check |
| `ant schema` | machine-readable schema, defaults, commands, examples, store path |
| `ant path` | data directory and database path |
| `ant export/import/backup` | phase 4; `backup` may land early |
| `ant open` | open the installed app if present (phase 4) |
| `ant --agent-help` | the agent rules in plain text |

`node add` refuses a key that already exists; `node set` is the idempotent form agents
use. `node set`:

- If the key exists, only the flags passed change; other fields stay.
- If the key is new, `--kind` and `--title` are required.
- Changing `--kind` without `--status` resets the status to the new kind's default.
- `--body-file <path>` reads the body from a file; `--body -` reads stdin.
- The JSON result includes `created: true|false`.

`node status <key> <status>` is the one-field convenience. It fails if the status is not
in the node's kind.

`edge add` is idempotent on `(from, to, kind)`: a second call updates the note. `edge rm`
requires `--kind` when more than one edge exists between the pair; otherwise it removes
the only one.

### JSON and exit codes

`--json` writes exactly one object to stdout and nothing else. Human mode writes prose to
stdout and errors to stderr.

```json
{ "ok": true, "data": { "items": [], "count": 0 } }
```

```json
{
  "ok": false,
  "error": {
    "code": "validation",
    "message": "status \"blocked\" is not in the node's kind",
    "details": { "key": "v1-schema" }
  }
}
```

| Exit | Meaning |
| --- | --- |
| 0 | success |
| 2 | usage or bad flags |
| 3 | not found |
| 4 | validation or conflict (duplicate key, status not in kind, edge already exists) |
| 5 | busy, I/O or migration failure |

Error codes: `usage`, `not_found`, `validation`, `conflict`, `busy`, `io`, `schema`.

`ant doctor` is the exception: it exits 1 when it finds problems and 0 when the graph is
clean. Its report is the output, not an error envelope; with `--json` it still uses
`{ok: false, error: {code: "doctor", details: {issues: [...]}}}` so an agent can parse it.

### Agent help

`ant --agent-help` must be short enough to read and specific enough to act on:

- run `ant schema --json` first;
- use `ant init` in the repo; do not create a second project for the same path;
- use the project's existing kinds; add a kind only when nothing fits, and say so;
- one node per meaningful unit of work; use a stable key;
- `node set` is idempotent; do not duplicate a node to change its status;
- edges need evidence: `blocks` is a real constraint, not a theme;
- `--actor` names the agent; `--json` is for machine output;
- never mass-delete; `project rm` needs `--yes`.

`ant schema --json` includes `schemaVersion: 1`, the command list, status tones, default
kinds and edge kinds, examples and the store path. List only commands implemented in that
build; phase 4 adds export/import to the list. An agent should not need to parse `--help`.

**Done when:** a temp-directory scenario runs every command in the table, checks the JSON
envelope and each exit code, and `cargo test -p ant-center-cli` passes. `ant doctor` exits
0 on a clean graph and 1 with a list on a broken one.

## 1.6 Put `ant` on PATH

Add root scripts:

```json
{
  "scripts": {
    "cli:build": "cargo build --release -p ant-center-cli",
    "cli:install": "bash scripts/install-cli.sh"
  }
}
```

`scripts/install-cli.sh` builds the release binary, makes `~/.local/bin`, and links
`~/.local/bin/ant` to `target/release/ant` with `ln -sfn`. It prints `command -v ant` and
`ant --version`. It is idempotent. If `~/.local/bin` is not on PATH, it prints the line to
add and exits non-zero rather than pretending to install.

The app's verify includes the CLI tests. The install script is not part of `verify`; it is
a hand check because it writes outside the repo.

**Done when:** `bun run cli:install` succeeds, `command -v ant` resolves to
`~/.local/bin/ant`, and `ant path` prints the same directory the app uses.

## 1.7 Minimal project surface

The app must not reference a dropped table. Replace the example route with a small project
screen until the graph arrives:

- `/` lists projects with name, path, active count, attention count and last change.
- Add project: name, path (Tauri dialog or text), description. Slug is derived and shown.
- Edit/archive/delete with the kit `Panel`, `TextField`, `Button`, `Confirm`, `Table`,
  `EmptyState` and toast patterns.
- Clicking a project shows a summary and its kinds. There is no graph route yet, and no
  fake graph.
- Settings and `/design` stay.

Commands added to the Tauri shell and the bridge:

`projects_list`, `projects_create`, `projects_update`, `projects_archive`,
`projects_delete`, `project_summary`, `db_version`, `events_recent`.

The bridge command table test must list the same names as the Tauri builder. Regenerate
bindings (`bun run bindings`) after adding commands.

When the window is open and the CLI creates a project, a simple poll of `db_version` on the
project screen is enough to refresh. The full graph poll is phase 2.

**Done when:** the app opens on a project list; a project made with `ant init` appears
without a restart; a project made in the app is visible to `ant project list --json`.

## Spikes

1. **`data_version` across connections.** Open two `Store`s on one file; read the version
   from each; write through one; assert the other reads a different value. Keep it as a
   test, not throwaway code. If it does not change, fall back to a `changes` table with a
   monotonic counter, written in the same transaction as each change.
2. **Two writers.** Two connections/processes write short transactions; the second waits
   on `busy_timeout` and then succeeds. Keep a test with a short timeout; do not use a long sleep.
3. **CLI and app on one file.** Run `ant node add` while a `Service` in the test holds the
   file open; assert the app’s next graph read sees the node. This proves the shared-file
   design before phase 2 builds on it.

## Done when

- `ant` is on PATH and can create a project, nodes and edges, read them back as JSON, and
  pass `ant doctor`.
- The app lists the same projects and reads the CLI's changes without a restart.
- The `items` example is gone; no dead table, command, route or test remains.
- `bun run verify`, `cargo test --workspace`, `kit doctor` and the three spikes pass.
- `docs/MODEL.md`, `docs/CLI.md`, `docs/DECISIONS.md` match the code.
- A fresh `ANT_CENTER_DATA_DIR` works from an empty directory, and a second open uses the
  same database.

## Risks

| Risk | Mitigation |
| --- | --- |
| The CLI and app drift into two implementations | The CLI consumes the service; no SQL in the CLI crate. A test opens a graph written by the CLI through the service and compares the DTO. |
| SQLite locking under two writers | WAL, short transactions, 5 s busy timeout, a two-writer test. The CLI reports `busy` (exit 5) rather than retrying forever. |
| `data_version` is per-connection and does not change as expected | Spike 1; fall back to a `changes` counter table. |
| The example leaks into the app | 1.1 deletes it first; the progress file records the removed paths. |
| `clap` adds build time or a large surface | It is confined to the CLI crate. The app and bridge do not depend on it. |
| The data directory disagrees between app and CLI | One platform function, one env override, one test that opens both. |
