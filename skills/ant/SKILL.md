---
name: ant
description: Use when tracking work in Ant Studio, updating the development graph, adding a milestone, phase, gate, spike, task, or decision, checking what is blocked, or reading `ant` status for a repository.
---

# Tracking Work with `ant`

Ant Studio stores each project as a typed, directed graph in one SQLite database shared by the desktop window and the `ant` CLI. There are **no deadlines** (no start dates, due dates, calendars, or schedules). Progress is modeled with node kinds, statuses, tones, and directed edges.

## First steps before editing a graph

1. Read the agent contract and defaults in context:
   ```sh
   ant --agent-help
   ant schema --json
   ```
2. Inside the repository you are tracking, ensure the project exists:
   ```sh
   ant --json init
   ```
   `ant init` is idempotent: it returns the existing project if the path is already registered, or creates one using the repo folder name.

## Rules

- **Use existing kinds first.** Inspect `ant --json kind list` before inventing new kinds or statuses. Add a custom kind only when nothing fits, and mention it explicitly in your reply.
- **One node per meaningful unit.** Give each unit a stable lowercase slug key (`v1-schema`, `spike-layout`, `gate-v1`).
- **Upsert with `ant node set`.** Use `ant node set <key> ...` to create or partially update a node (`ant node add` fails on existing keys). Update statuses with `ant node status <key> <status>` rather than creating duplicate nodes.
- **Add edges only for real structure.** Add an edge only for a real constraint, real phase containment, or real evidence trail:
  - `blocks` goes from blocker to blocked (`blocker -> blocked`).
  - `depends-on` goes from dependent to dependency (`dependent -> dependency`).
  - `contains` goes from phase to child (`phase -> child`).
  - `informs`, `validates`, `supersedes`, `relates-to` carry dashed supporting relationships.
- **Always identify yourself and request JSON.** Pass `--actor agent:<your-name>` (or export `ANT_ACTOR=agent:<your-name>`) and `--json`, and report the node/edge keys you created or updated.
- **No deadlines.** Never pass or invent date flags or schedule timelines.
- **Never mass-delete.** `ant project rm` and `ant node rm` require `--yes`, and `ant import` requires `--replace --yes`.

## Checking what needs attention

```sh
ant --json status
ant --json next
ant --json doctor
ant --json log --limit 10
```

`ant next` lists nodes whose status tone is `warning` or `danger` (such as `blocked` tasks, `open`/`failed` gates, or unanswered `question` spikes).

## Example (in a temporary data directory)

Run examples against `ANT_CENTER_DATA_DIR` first so you never pollute the user's workspace database:

```sh
export ANT_CENTER_DATA_DIR="$(mktemp -d)"
export ANT_ACTOR="agent:example"

ant --json init --name "Example" --path "$PWD"
ant --json node set v1-schema --kind milestone --title "v1 schema" --status active
ant --json node set spike-layout --kind spike --title "Graph layout" --status exploring
ant --json node set decision-layout --kind decision --title "Layered layout" --status proposed
ant --json edge add spike-layout decision-layout --kind informs --note "settles the layer pass"
ant --json edge add v1-schema decision-layout --kind depends-on
ant --json node status decision-layout accepted
ant --json next
```

## Portable backup, export, and opening the window

- `ant backup` writes a consistent SQLite snapshot under `backups/ant-<UTC>.db` (keeping the 7 newest).
- `ant export [--project <slug>] [--out file.json]` exports projects, kinds, edge kinds, nodes (including positions), and edges cleanly without events.
- `ant import file.json --replace --yes` takes a backup first and atomically replaces rows cleanly inside one transaction.
- `ant open` opens or focuses the Ant Studio desktop window without spawning a duplicate instance.
