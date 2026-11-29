# `ant`

The native command over the same service as the window. One JSON envelope, no deadlines.

## Run

```sh
ant --json path
ant init --name "Lancelot"          # inside the repo; idempotent
ant node set v2-schema --kind milestone --title "v2 schema" --status active
ant edge add export-json v2-schema --kind depends-on
ant next --json
```

Global flags:

| Flag | Meaning |
| --- | --- |
| `--json` | exactly one JSON object on stdout |
| `--project <slug>` | project; otherwise `ANT_PROJECT`, the longest project path that contains the cwd, or the only project |
| `--data-dir <dir>` | override the data directory |
| `--actor <name>` | writer; `ANT_ACTOR` is the fallback; default `cli` |
| `--agent-help` | print the agent contract |
| `--version`, `--help` | the binary's version and usage |

## Commands

| Command | Purpose |
| --- | --- |
| `ant init [--slug] [--name] [--path]` | create the project for the current repo, or print the existing one |
| `ant project list [--include-archived]`, `show`, `add`, `update`, `archive`, `unarchive`, `rm --yes` | projects |
| `ant kind list`, `add`, `update`, `rm` | node kinds; statuses are `id:tone` |
| `ant edge-kind list`, `add`, `update`, `rm` | edge kinds; `solid` or `dashed` |
| `ant node list [--kind] [--status] [--attention]`, `show`, `add`, `set`, `status`, `rm --yes` | nodes |
| `ant edge list`, `add`, `rm` | directed edges; `add` refreshes the note when the same link exists |
| `ant graph` | the project's full graph |
| `ant status` | current project, counts and attention |
| `ant next` | nodes whose status tone is `warning` or `danger` |
| `ant log [--limit]` | recent events |
| `ant doctor` | integrity, dangling edges, cross-project edges, unknown statuses |
| `ant path` | data directory and database path |
| `ant schema` | machine-readable schema, defaults, commands and examples |

`node add` refuses an existing key. `node set` is the idempotent form for agents:

- if the key exists, only the flags passed change;
- if it is new, `--kind` and `--title` are required;
- changing `--kind` without `--status` resets to the new kind's default;
- `--body-file <path>` reads a file; `--body -` reads stdin;
- the result is `{ "node": …, "created": true|false }`.

## No deadlines

There is no `--due`, `--start`, timeline or calendar in the CLI. Dates are not part of the
model. Use `node status` and edges for progress. Audit timestamps are returned as integers
but are not input.

## JSON

```json
{ "ok": true, "data": {} }
```

```json
{
  "ok": false,
  "error": {
    "code": "validation",
    "message": "status \"blocked\" is not in the node's kind",
    "details": null
  }
}
```

Codes: `validation`, `notFound`, `conflict`, `invalidState`, `io`, `cancelled`, `internal`.

| Exit | Meaning |
| --- | --- |
| 0 | success |
| 1 | internal or invalid state |
| 2 | usage or bad flags |
| 3 | not found |
| 4 | validation or conflict |
| 5 | io / database busy |

## Agent rules

Use `ant --agent-help` and `ant schema --json` before writing. Use the project's kinds;
add a kind only when nothing fits. One node per meaningful unit, stable keys, statuses
instead of duplicates, and an edge only for a real constraint, containment or evidence
trail. Pass `--actor agent:<name>` and `--json`. Do not mass-delete.
