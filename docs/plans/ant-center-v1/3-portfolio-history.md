# Phase 3 — Portfolio and history

Goal: the app answers “what is happening across my apps?” without opening every graph,
and shows what changed without turning into an audit product.

The graph is still the source. This phase adds lenses and the queries behind them. There
are no deadlines, due dates or calendars in v1.

## 3.1 All-projects overview

Replace the phase 1 project list with the overview at `/`.

- A table, not KPI tiles. Columns: Project, Active, Needs attention, Last change.
  Path and description are in the row's detail or muted under the name, not a second card.
- Clicking a row opens the project's graph. The current project is marked with the accent.
- **Needs attention** is the count from 3.2. **Last change** is the latest event.
- A second table, **Needs attention**, lists up to 20 nodes across projects: project, node,
  status and the reason (the status label). A row opens the project graph with that node
  selected.
- A **Recent** list shows the last 10 events across projects, with actor. This is the only
  activity stream; no charts, no sparklines.
- Empty data: no projects → **Add project**. Projects but nothing needs attention → the
  table with no second section and no sentence explaining that all is well.
- Search filters the project table by name and path. No global node search in v1; the
  command palette can navigate to a project.
- If Q4 is yes, add `ant project discover <dir>`: list child directories that look like
  repos (`package.json`, `Cargo.toml`, `pyproject.toml`, or `.git`), show them, and create
  a project only for the confirmed ones. It seeds kinds and creates no nodes. The app gets
  an **Add from folder** action that calls the same use case. A second run skips paths
  that already belong to a project.

**Done when:** the overview counts match the project graphs; an open gate and a blocked
task appear; recent events name the actor; the table is keyboard navigable and the empty
states are honest.

## 3.2 Attention, consistently

Attention is derived, never stored as a second flag. One service query and one frontend
selector use the same rules:

| Condition | Meaning |
| --- | --- |
| status tone `warning` | needs a decision or is waiting (for example an open gate, by its status label) |
| status tone `danger` | blocked, failed or missed |
| status tone `active` | in progress |
| status tone `done` | finished |
| status tone `neutral` | planned or parked; not attention |

`ant next` returns attention nodes sorted by tone (`danger` before `warning`), then title.
The overview's **Needs attention** section uses the same order. No node is listed twice.

**Done when:** a test seeds one node per tone; the query returns exactly the warning and
danger nodes; `ant next --json` and the overview agree.

## 3.3 History

- The node panel gets a **Last changes** section: the latest five events for that node,
  with actor, action and time. It is read-only.
- The project screen gets a **Recent** link or section with the latest events for the
  project. The overview has the cross-project list.
- No full audit screen, no restore button, no undo in v1. Deletions are confirmed and
  rely on the database backup. The CLI's `ant log` is the full view for an agent.
- Event summaries are short and factual: “created milestone v1-schema”, “set status of
  gate-release to passed”, “linked spike-layout informs decision-layout”. They are not
  rendered as a sentence with a subjectless verb.
- Timestamps here are audit evidence, not deadlines: `created_at`, `updated_at` and
  `events.at` are recorded automatically and are not editable.

**Done when:** an app edit and a CLI edit both appear in the node's last changes with the
right actor; deleting a node does not break the project's history; `ant log --json` and
the panel agree on the latest five.

## 3.4 Navigation and command palette

- `⌘K` opens the kit command palette with: every project, the current project's recent
  nodes, and the app's main actions (new project, new node, settings, kinds). The list is
  built from data already loaded; no network.
- Project entries say `Project · name`; node entries say `Node · title · kind`. A node
  entry navigates to `/p/<slug>?node=<key>`.
- The palette does not replace the list; it is a launcher. If a search would need a full
  database scan, it waits for a later phase.
- `⌘0` fits the graph only on the graph view; in the list it does nothing and the shortcut
  is not advertised there.

**Done when:** palette entries navigate correctly from any screen; a stale node entry
after a CLI delete shows a not-found message and refreshes; the palette is keyboard-only
operable.

## 3.5 Performance and edge cases

- Target: 20 projects, 500 nodes, 2,000 edges. The overview query must not load every
  node body; the graph query may load one project's graph.
- The list uses the kit `VirtualList` only if a measured 500-row table stutters; do not add
  it pre-emptively.
- Long titles are truncated in the graph with a title attribute and full text in the
  panel; they wrap in the list and panel. No horizontal scroll on the page.
- A node whose kind was deleted cannot exist (deletion is refused), but a project imported
  from an older schema may have an unknown status; `ant doctor` reports it and the app
  shows it as a plain label rather than crashing.
- An empty graph, a one-node graph, a cycle and a self-loop from a corrupt import are
  covered by tests or hand checks.

**Done when:** the measured overview and 500-node graph stay responsive; no page-level
horizontal scroll at 1024 px; corrupt cross-project edges are reported by `ant doctor` and
do not render in the wrong graph.

## Done when

- The overview shows every project with active and attention counts that match the graphs.
- If Q4 is yes, discovery lists repo-like folders and creates only the confirmed projects.
- The attention rules are shared by the overview, filters and `ant next`.
- History is visible where it is useful; no audit suite was built.
- The command palette navigates projects and nodes.
- `bun run verify`, `ant doctor` and the design checklist pass.

## Risks

| Risk | Mitigation |
| --- | --- |
| “One stop shop” grows into a dashboard with charts | Tables and counts only; no sparklines, KPI tiles or charts. The graph is the visual surface. |
| Attention duplicates state and drifts | One derived query and one selector, with a shared test; no `attention` column. |
| Overview is slow because it loads bodies | Summary query selects counts and last event, not node bodies; measure at 500 nodes. |
| History turns into an audit product | Latest-five panels and `ant log`; no restore, diff or undo UI in v1. |
