# Ant Studio — Design

Source of truth for the exploration: `ui.fig` (OpenPencil, local and gitignored). The
tracked summary is [`exploration.md`](exploration.md). Tokens live in
`app/src/lib/styles/tokens.css`; the app's `/design` page is the live check.

## Character

A pinned field map on a studio workbench: calm, legible and workmanlike, with a warm paper
surface, dark forest ink and tangerine for the one thing that needs a look. The graph is a
working map, not a dashboard. It must not feel corporate, gamified, or like a project
management suite.

## Additions to the principles

- **No deadlines.** There is no date, deadline, overdue state, calendar or timeline in the
  app. The graph tracks dependency, status and history.
- **The release is the anchor.** In Flow layout the selected release is the sink at the
  bottom right; hard edges move down and right.
- **The list is the complete wireframe.** Every graph node is also readable and editable in
  the list and panel; the canvas is never the only surface.
- **The CLI is visible.** The app shows the command that would make a change where that is
  useful, but never pretends to be a terminal.

## Palette

**D · Colony** is installed for light mode in `app/src/lib/styles/tokens.css`, paired with a
carbon-and-orange dark theme; the built-in theme is the default, and a person may choose an
external theme instead.

| App colour | Role | Light | Dark |
| --- | --- | --- | --- |
| paper / carbon | `bg` | `#f4efe3` | `#151517` |
| paper-sunk / carbon-deep | `bg-inset` | `#eae2d2` | `#0e0e10` |
| card / graphite | `surface` | `#fffcf3` | `#1e1e21` |
| ink / chalk | `fg` | `#1e241d` | `#f2efe9` |
| forest / orange | `accent` | `#2e5a40` | `#f08238` |
| tangerine / amber | `warning` | `#9a5414` | `#eab54c` |
| moss / emerald | `success` | `#3b6b45` | `#6cc48e` |
| clay / coral | `error` | `#9c3a2b` | `#ef746a` |

The contrast pairs are checked by `app/src/lib/styles/tokens.test.ts`. Status tones are the
only semantic colour; kinds and edges get none.

## Type

**Atkinson Hyperlegible Next**, self-hosted with `@fontsource`, regular and strong weights.
Scale: 12 px caption, 14 px body, 16 px strong, 22 px heading, 32 px page title.

## Workspace

The graph is a field map, not a dashboard: plain paper, 1 px borders, no shadows, no
gradients and no per-kind colours. The dependency cascade is the default; Free is the
manual fallback. Node cards, the edge language, the list, the inspector and the kinds
editor are reproduced on `/design` beside the token boards.

## Layout

Window 1280 × 800, minimum 1024 × 700. Sidebar 196 px. Right panel 360 px. Content padding
32 px. Corner radii 4/6/8/12; status pills. No horizontal page scroll at 1024 px.

## Motion

Regular, answering what a person did. One small finish when a node reaches a `done` tone;
see [motion.md](motion.md). No ambient motion, no confetti, no sound.

## Components the app adds

| Component | Notes |
| --- | --- |
| Project row | name, path, counts; attention is a number plus a label, not a colour alone |
| Node card | kind mark, title, status dot plus label; no due date |
| Edge layer | SVG under the node buttons; solid and dashed styles; labels on selection/hover |
| Graph/list switch | Graph and List are complete alternatives |
| Inspector | title, kind, status, body and edges; no dates |
| Kinds editor | node kinds and edge kinds; statuses are data |

## Screens in the design file

- `01 · Full app` — four complete project workspaces.
- `02 · Graph and nodes` — node surfaces, selection, statuses and edge languages.
- `03 · Shell and controls` — project rows, sidebars, headers and toolbars.
- `04 · Inspector and overlays` — inspector headers, edge rows, history rows, gate actions,
  command palettes and creation composers.
- `05 · Screens` — all projects in Field Atlas, kinds editor in Signal Room, graph in Index.
- `06 · Dependency flow` — the Colony graph laid out by dependency rank, release at the
  bottom right, path highlighted. No time axis.

## Workspace audit

| Surface | Finding | Change |
| --- | --- | --- |
| All projects | Archive and Delete competed with the project link on every row. The blank state also appeared after a failed load. | Rows lead with the project name, description and path, followed by comparable counts. Edit opens a dedicated sheet with project management actions. Loading failures offer Retry. |
| Navigation | The active project depended on text colour, and Settings moved as the project list grew. | A filled row identifies the current destination. Settings lives in the sidebar footer. |
| Graph and list | Opening an inspector displaced the header into extra rows. The list exposed layout controls that only affected the graph. | Project identity, view and edit actions share the full-width header. Layout, Tidy, Fit and zoom sit along the canvas footer. |
| Node inspector | Linking fields occupied space before a target was wanted, and Save scrolled away. | Links are grouped by direction. The link form opens on demand. Save and the unsaved indicator stay in the footer. Release nodes expose direct and indirect prerequisites. |
| Kinds and filters | The full kind catalogue sat above each editor. Checking a status also selected identically named statuses in other kinds. | Kind editing has its own panel view. Status choices identify their owning kind. Used statuses offer a filtered list of affected nodes. |
| Keyboard and dialogs | The add-project command focused a field that could be absent. A destructive confirmation initially focused its destructive action. | The command opens the form. Confirmation starts on Cancel and contains keyboard focus. |

| Workspace polish | Internal dividers, metadata contrast, table/header/footer alignment, button shortcuts, and Kind status row layout drifted across components. | Unified `--space-6` horizontal gutters across workspace header, toolbar, list table, and canvas footer; replaced `--color-fg-subtle` metadata text with `--color-fg-muted`; removed uppercase letter-spacing on inspector subheadings; aligned `<strong>` weights to `--weight-strong`; added shortcuts on Kinds/Link/Save; added column labels and icon preview in Kinds; improved `Segmented` tabs, release prerequisites, and `<Select>` footer parity. |

Flow orders prerequisites before dependents. Edge arrows keep the stored relationship direction,
including the arrow from a dependent to its prerequisite for `depends-on`. Dragging in Flow
captures the displayed arrangement in Free. Tidy asks before replacing stored positions.
The chosen layout is remembered per project on this device.

The revised screens were exercised with the workspace unit/type/token/Rust suites. Live browser
visual verification at 1024×700 and 1280×800 in both appearances is still open (the local
webview browser failed to attach its isolated world).
