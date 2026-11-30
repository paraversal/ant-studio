# Model

One SQLite database, `ant.db`, under the app's data directory. The graph is the source;
the window and `ant` are two front ends over the same store.

## Projects

| Column | Type | Rule |
| --- | --- | --- |
| `id` | integer | primary key |
| `slug` | text | unique; lowercase letters, digits and single hyphens; starts with a letter; 1–40 |
| `name` | text | 1–200 characters after trimming |
| `path` | text, nullable | canonical repo path; unique when present |
| `description` | text | plain text |
| `created_at`, `updated_at` | integer | audit milliseconds |
| `archived_at` | integer, nullable | archives hide a project without deleting its graph |

## Kinds

Every project owns its node kinds and edge kinds. The default preset is seed data, not an
enum in the app.

`node_kinds`: `id`, `project_id`, `slug`, `label`, `icon`, `statuses` (JSON), `default_status`,
`position`, `created_at`, `updated_at`.

`statuses` is an array of `{id,label,tone}`. A kind has at least one status and exactly one
default that exists. A status id is unique inside the kind. Tones are `neutral`, `active`,
`warning`, `danger`, `done`; only `warning` and `danger` need attention.

`edge_kinds`: `id`, `project_id`, `slug`, `label`, `inverse_label`, `style`, `position`,
`created_at`, `updated_at`. Style is `solid` or `dashed`.

The default kinds are:

| Slug | Statuses | Default |
| --- | --- | --- |
| `phase` | planned, active, done | planned |
| `milestone` | planned, active, done, missed | planned |
| `gate` | open, passed, failed | open |
| `spike` | question, exploring, answered, abandoned | question |
| `task` | todo, doing, blocked, done | todo |
| `decision` | proposed, accepted, rejected, superseded | proposed |
| `release` | planned, building, shipped, pulled | planned |
| `note` | open, archived | open |

The default edge kinds are `contains`, `blocks`, `depends-on`, `validates`, `informs`,
`supersedes` and `relates-to`. Direction is `from → to`: `blocks` goes from the blocker to
what it blocks; `depends-on` goes from the dependent to what it needs. `validates`,
`informs`, `supersedes` and `relates-to` are dashed.

## Nodes

`nodes`: `id`, `project_id`, `kind_id`, `key`, `title`, `body`, `status`, `x`, `y`,
`created_at`, `updated_at`.

- `key` is unique in its project and has the same shape as a slug.
- A node's `status` must be one of its kind's statuses.
- `title` is 1–200 characters after trimming; `body` is plain text and at most 20,000
  characters; newlines are preserved.
- `x` and `y` are optional finite numbers. They are manual positions, not dates.
- There are no `start_on`, `due_on` or other deadline columns. `created_at` and
  `updated_at` are audit evidence and are not edited by a person.

## Edges

`edges`: `id`, `project_id`, `kind_id`, `from_node_id`, `to_node_id`, `note`, `created_at`,
`updated_at`.

- Both ends must be nodes in the edge's project.
- `from != to`; self-links are refused.
- `(project_id, from_node_id, to_node_id, kind_id)` is unique.
- A kind must belong to the project.

## Events

`events`: `id`, `at`, `actor`, `project_id`, `entity`, `entity_id`, `action`, `summary`.

The event is written in the same transaction as the write. `entity` is `project`, `kind`,
`edgeKind`, `node` or `edge`; `action` is short and factual (`created`, `updated`,
`status`, `deleted`). Events deliberately have no foreign key, so history outlives a
deleted row. There is no deadline event.

## Deletion

- Project delete cascades kinds, nodes and edges. It needs explicit confirmation, and the
  CLI writes a SQLite backup first.
- Node delete cascades its edges.
- Kind delete is refused while a node uses it.
- Edge-kind delete is refused while an edge uses it.
- Removing a status from a kind is refused while a node uses that status.

## Data path

`ANT_CENTER_DATA_DIR` when set; otherwise:

- macOS: `~/Library/Application Support/ant-center`;
- Windows: `%LOCALAPPDATA%\ant-center`;
- other Unix: `~/.local/share/ant-center`.

The database is `ant.db`, the settings file `settings.json`, and backups live under
`backups/`. The app and CLI both call `ant_center_platform::data_dir`.

## Backups and portable export

- Backups use SQLite `VACUUM INTO` (`backups/ant-<UTC>.db`), keeping the seven newest copies
  in the backups directory. The desktop app takes an automatic backup on launch when the
  newest copy is more than 24 hours old; migrations, project deletes, and imports also
  take a backup first.
- `ant export` writes versioned JSON (`schemaVersion: 1`) containing projects, kinds,
  edge kinds, nodes (including manual `(x, y)` positions), and edges without events. Paths
  inside `$HOME` are shortened to `~/…` and expanded again on import.
- `ant import <file> --replace --yes` rejects newer `schemaVersion` values, validates the
  entire bundle upfront, takes a backup, and replaces rows in one SQLite transaction so an
  open window reloads cleanly via `PRAGMA data_version`.
- A database file that cannot be opened or has an unknown migration version is refused and
  never overwritten.

## Migrations

Forward-only SQL is embedded at compile time. `schema_migrations` records each version.
Before applying a new migration to an existing database, the store writes a copy under
`backups/`. A database with a version this binary does not know is refused.
