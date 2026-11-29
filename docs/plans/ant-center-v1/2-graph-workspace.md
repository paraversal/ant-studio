# Phase 2 — The graph workspace

Goal: the app is the thing the plan describes. A person can make a project, see its
seeded kinds, build a graph of work, edit a node, link it to others, and find the same
graph after a restart or a CLI write.

This is the largest phase. The graph canvas, the node panel and the kinds editor are one
workspace; they are listed separately here so each can be finished and tested.

## 2.1 App shell and project routes

Replace the template shell with the app's information architecture:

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

- Sidebar: “All projects”, then one row per project. A row shows a status dot from the
  project's attention level, or no dot when there is nothing to say. The current project
  is marked with the accent, not a second colour.
- Header: project name, a segmented `Graph / List` switch, a `Layout: Flow / Free`
  control, search, `Node`, `Link`, `Tidy`, `Kinds`. Flow is the default.
- Content: graph plane or list. The right panel opens for a node, a new node, kinds or
  settings; the content gives way rather than sitting under the panel.
- Routes: `/` (all projects), `/p/[slug]` (project; `?view=` and `?node=` make the view
  and selection linkable), `/settings`, `/design`, `/design/motion`.
- The window has a minimum of 1024×700. Below 1100 px the right panel overlays the content
  but still traps nothing; the app is a desktop window, not a phone layout.
- Empty states: no projects → the action to add one; project with no nodes → the action to
  add a node. No explanatory sentences.

**Done when:** the shell shows all projects and a project route from the CLI or the app;
`⌘1`/`⌘2` switch views; the sidebar and header keyboard order is sensible; the app builds
for the browser bridge.

## 2.2 Project management

- Add project with name, path and description. The slug is derived from the name, checked
  for collisions and shown before saving. If the user types a path, offer the folder
  picker; the path is optional.
- Add seeds the default kinds and edge kinds in one transaction (phase 1).
- Edit name, path, description. Slug is stable and not editable.
- Archive hides a project from the default sidebar without deleting its graph; unarchive
  from Settings or the all-projects screen.
- Delete requires a confirm that names the node and edge count; it cascades and cannot be
  undone. `ant project rm --yes` is the CLI equivalent.

**Done when:** a project can be created, renamed, archived, restored and deleted; the
seeded kinds appear; a duplicate slug is refused with the existing project named.

## 2.3 Kinds editor

A right-hand panel with two tabs: **Node kinds** and **Edge kinds**.

Node kind:

- label, icon, statuses, default status;
- status rows: id (read-only after creation), label, tone (`neutral`, `active`, `warning`,
  `danger`, `done`);
- add a status, remove an unused status; changing a tone or label is immediate;
- removing a status that any node uses is refused with the count and a filter link;
- changing the default status is allowed if it exists;
- deleting a kind that any node uses is refused; an unused kind can be deleted;
- adding a kind with no statuses is refused; at least one status and a default are
  required.

Edge kind: label, inverse label, solid/dashed, add/delete. Slug is stable after creation.
A used edge kind cannot be deleted.

Icons: a curated set of about 24 simple inline SVG marks, named after the Lucide icon they
resemble. The app draws them itself; do not add an icon package and do not fetch an icon
at run time. The set includes the defaults in phase 1; if a requested name is not in the
set, the stored name is kept but the fallback draws. This keeps the stored data portable
and the bundle small.

**Done when:** a custom kind can be made with three statuses and used by a node; an unused
kind can be deleted; a used kind and a used status are refused; the CLI sees the change in
`ant kind list --json`; the graph renders the new icon or the fallback.

## 2.4 Graph loading and live reload

One `graph_get(project)` call returns the `GraphDto`: project, kinds, edge kinds, nodes,
edges and version. The graph screen loads it once, then:

- poll `db_version` every second while the window is visible, including when it is in the
  background; stop when hidden or minimised, and poll once on show;
- if the version changed, fetch the graph;
- if no panel draft is dirty, replace the data and keep the selected node by id;
- if a panel draft is dirty, keep the draft and show a one-line “Graph changed” bar with
  **Reload** and **Keep editing**; do not silently overwrite typing;
- the app's own mutations return the new graph and update the version, so they do not
  trigger a second fetch.

The poll interval is a constant in one module. A test covers the compare/reload decision,
not a browser timer.

**Done when:** a CLI `node set`, `edge add` or `node rm` appears in an open graph within
1.5 s while the window is visible (or on the next show); a CLI change while a node is
being edited shows the bar and does not lose the text; an app edit is visible immediately
in `ant node show --json`.

## 2.5 Graph canvas

Rendering:

- The plane is a positioned HTML layer inside a pan/zoom transform. Nodes are `<button>`
  elements and keep real text, focus rings and hit areas. Edges are an SVG layer below
  them with 1 px paths and arrowheads; labels appear for the selected edge and on hover.
- A node card: kind icon and label (muted), title and status dot with its label. A
  selected node gets the accent border; everything else is a 1 px border on `surface`.
  No per-kind colours. No coloured edge strips.
- Dashed edge kinds use a dashed stroke; solid kinds use a solid stroke. `relates-to` and
  other soft kinds are visually quieter, not a different hue.
- Nodes without an edge sit in an “unlinked” area on the left or bottom; the label is a
  count, not a sentence.

Layout:

- A pure `layout.ts` module takes nodes and edges and returns positions. The default is
  the **dependency cascade** from the [exploration](../../design/exploration.md): rank
  each node by its longest path to the selected release (or the release with no outgoing
  hard edges), place `x` by rank and `y` by dependency depth, and put the release at the
  bottom right as the sink. There is no time axis. Every hard edge moves down and right.
  Soft edges may cut back and are dashed.
- Cycles are collapsed into strongly connected components for ranking, then drawn inside
  their rank. `depends-on` cycles are still a warning in `ant doctor`, not a database
  error. Nodes in a rank sort by kind position, status position, then title.
- A **Free** mode keeps manual positions and is the fallback when a graph is too cyclic or
  too connected for the rank to read. `Tidy` recomputes the dependency cascade; a drag in
  either mode writes a manual position on pointer-up.
- Selecting a release traces its ancestor path and highlights the edges — the “what leads
  to v2?” view. The inspector lists direct prerequisites and offers the full path.
- A new node with no position is placed near the selected node, or in the first free slot
  of the unlinked area when nothing is selected. A graph with no stored positions is
  tidied on load.
- Pan by dragging the background or scrolling; zoom with pinch/ctrl-wheel and the `+`/`−`
  buttons; `Fit` (`⌘0`) frames every node with padding. Zoom is clamped to 25–200%.

Interaction:

- Click a node to select it and open the panel. Double-click or Enter opens the panel with
  the title focused.
- Drag a node to move it; a click without movement selects. Pointer capture, a movement
  threshold, and no text selection.
- `Link` enters link mode: click the source (or use the selected node), then a target,
  then choose an edge kind. `Esc` leaves link mode. The panel has the same link action as
  a form so it works without the canvas.
- `Tidy`, `Fit`, zoom and link mode are buttons with shortcuts shown on them; no
  icon-only control without a label.

**Done when:** a graph of at least 30 nodes with mixed kinds and all default edge kinds
draws without overlap at 1280×800; cycles and unlinked nodes render; drag positions
survive a restart; `Tidy` and `Fit` work; keyboard focus reaches every node and the panel.

## 2.6 Node panel

The panel is the reading and editing surface for one node. It replaces a modal.

Fields:

- title (text, required);
- kind (select from the project's node kinds);
- status (select from the chosen kind's statuses; changing kind resets to its default);
- body (plain text, paragraphs, newlines preserved);
- edges: outgoing and incoming, grouped by direction, each with kind label, other node
  title, note, and an unlink control; clicking the other title selects it;
- a link form: search a node by title/key, choose an edge kind, optional note;
- delete with a confirm that names how many edges will go.

Behavior:

- New node: the panel opens in create mode with the project's first kind and its default
  status; `⌘↵` saves, `Esc` cancels.
- Existing node: explicit **Save** (`⌘↵`); a dirty draft is marked. Switching selection
  with a dirty draft asks to discard; clicking outside does not.
- `⌘S` and `⌘↵` save; the button shows busy and cannot fire twice.
- Validation errors are inline at the field, not a summary banner. The panel keeps the
  draft so nothing typed is lost.
- Delete removes the node and its edges; a toast says what was deleted. No undo in v1.
- Status change to a `done` tone is the one “finished” moment: a short check/stamp on the
  status line, skipped under reduced motion. No confetti, no sound.

**Done when:** a node can be created, edited, linked, unlinked and deleted entirely from
the panel; validation catches an empty title, a status from another kind and a self-link;
the panel works at 1024 px width.

## 2.7 Filters and search

- A search field matches title, key and body, case-insensitively.
- Kind and status filters are multi-selects. The status options are the union of the
  chosen kinds' statuses, grouped by kind label.
- An “Attention” toggle keeps nodes whose status tone is `warning` or `danger`.
- Non-matching nodes and their edges are hidden, not dimmed; stored positions stay, so
  turning a filter off restores the layout. The header shows `12 of 30` and a clear-filter
  action.
- No results is an empty state with **Clear filters**, not a sentence explaining the
  filter.
- Filtering is client-side and debounced by one frame; it does not refetch.

**Done when:** search, kind, status and attention filters combine; clearing restores the
full graph at the same positions; the count is correct; no filter hides the selected
node's panel.

## 2.8 List view

The list is the accessible, sortable equivalent of the graph and the place to scan work.

- Columns: Title, Kind, Status, Edges. Status is a dot plus its label.
- Sort by title, kind or status; default is kind position then title.
- Row click or Enter selects the node and opens the panel. The selected row uses the
  selection token, not a second accent.
- The same search and filters apply. Kind/status groups are plain rows with a heading
  when grouped; no cards.
- Empty project and empty filter have distinct empty states; the empty project offers
  **Add node**.

**Done when:** every node in the graph appears in the list; sorting and filters agree with
the graph; the list is fully keyboard operable; the panel opens from a row.

## 2.9 Keyboard and accessibility

| Key | Action |
| --- | --- |
| `N` | new node |
| `L` | link the selected node |
| `E` | kinds panel |
| `⌘F` / `/` | search |
| `⌘1` / `⌘2` | graph / list |
| `⌘0` | fit graph |
| `⌘S`, `⌘↵` | save the panel |
| `Esc` | leave link mode, close the panel, clear the selection |
| `?` | shortcuts |

Single-letter shortcuts do not fire while a text field, textarea or select has focus, or
while a dialog is open. The shortcuts dialog uses the kit component and lists real
bindings, not aspirational ones.

Accessibility:

- Every graph node is a button with an accessible name that includes title, kind and
  status. Edges are not focus stops; the panel's edge list is their accessible form.
- The list view is the complete non-visual representation. The graph is never the only way
  to read or change a node.
- Focus is visible in both themes; the panel moves focus to its title on open and returns
  it to the selected node on close.
- Status is never colour alone: dot plus label. Warnings and errors have text.
- Reduced motion removes the panel spring and the done stamp; the state change still
  happens.
- The window does not rubber-band; the graph plane owns its scroll/pan; the page body
  does not scroll behind the panel.

**Done when:** the whole create/edit/link/delete flow runs with the keyboard alone; a
screen reader reads the list and the panel; focus returns correctly; `prefers-reduced-motion`
is respected; the shortcuts dialog matches the bindings.

## 2.10 Design pass

After the mechanics work:

- If a local `ui.fig` exists, open it with OpenPencil before writing the palette; the
  design file is the reference for look and feel, not for data. Compare `/design` to its
  system frame and record any departure in `docs/design/README.md`. Without it, the brief
  is the reference.
- Put the brief's palette into `app/src/lib/styles/tokens.css`, light and dark, keeping
  every token name. Install the chosen typeface with `@fontsource` and set `--font-ui`.
- Write the character in `docs/design/README.md` and the first motion choices in
  `src/lib/motion/choices.ts`. The graph is the app; the character shows in its calm
  density, its 1 px edges and the done stamp, not in decoration.
- Add the graph, node card, panel, kinds editor and list to `/design` in their states.
- Check `docs/design/principles/CHECKLIST.md` in the running app: light/dark, contrast,
  focus, labels on icon-only controls, keyboard, reduced motion.
- No gradients, shadows, coloured edge strips, KPI cards or narrated empty states.

**Done when:** the design page and the real screens agree; the palette passes the token
test; the app has been looked at in light and dark, full and reduced motion, at 1024 and
1280 px.

## Done when

- A project can be created, its kinds edited, and a graph of phases, milestones, gates,
  spikes, tasks, decisions and releases built and linked.
- The graph survives restart, drag positions survive, `Tidy` and `Fit` work.
- The default Flow layout puts the selected release at the bottom right; every hard edge
  moves down and right; selecting the release highlights its path. Free mode keeps manual
  positions.
- A CLI write appears in the open app; an app write is visible to the CLI.
- A node can be managed entirely from the panel or the list, with the keyboard.
- `bun run verify`, `cargo test --workspace`, `kit doctor` and `ant doctor` pass.
- The design checklist is checked in the running app, not only in code.

## Hand checks

1. Empty data directory: create a project; the seeded kinds are there; add a phase, a
   milestone under it, a gate that validates it, a spike that informs a decision, and two
   tasks that depend on the milestone; link them; select the release: it sits at the
   bottom right, every ancestor is above and left, and the path is highlighted; restart.
2. Add a custom kind `experiment` with statuses `idea`, `running`, `read`, `dropped`;
   use it; try to delete it; add a status to it; try to remove a used status.
3. Make a 3-node cycle with `depends-on`; the graph draws; `Tidy` is stable; `ant doctor`
   warns but exits 0.
4. Drag five nodes; run `Tidy`; cancel once; run again; positions change; restart; the new
   positions stay.
5. Open a node panel, start typing, run `ant node status <key> done` from a terminal; the
   bar appears; **Reload** updates the status but not the draft; **Keep editing** keeps the
   draft.
6. Filter to `gate` + `open`; the count is right; clear; positions are unchanged.
7. Keyboard only: create a node, edit its title, link it, open the list, delete it.
8. Light and dark; reduced motion; 1024×700; a long title; a node with no edges.

## Risks

| Risk | Mitigation |
| --- | --- |
| The graph turns into a hairball | Dependency rank, kind/status order, unlinked area, filters, `Tidy`; test 30 and 200 nodes. If the cascade gets too wide, offer Free mode. Do not add a force simulation in this phase. |
| Reload loses typing | Dirty-draft tracking and the “Graph changed” bar; a test for the decision. |
| The panel and graph duplicate state | The panel edits a draft; save returns the new graph; selection is by id. No second store. |
| Keyboard support is bolted on | The list view is built alongside the graph and is the complete equivalent; shortcuts are tested from a text field and a dialog. |
| The kinds editor becomes a form builder | It edits only label, icon, statuses and default. Custom fields are out of scope; body holds detail. |
| Colours multiply per kind | No per-kind colour. Status tones are the only semantic colours; edges are muted. |
