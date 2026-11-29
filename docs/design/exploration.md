# Ant Studio — UI exploration

The exploration lives in `ui.fig` at the repo root. It is local and ignored by
`.gitignore` (`*.fig`); this page is the tracked summary.

Pages:

| Page | What is there |
| --- | --- |
| `01 · Full app` | Four complete project workspaces: Field Atlas, Signal Room, Index, Colony. Same data in every frame. |
| `02 · Graph and nodes` | Six node surfaces, four selection states, six status treatments, five edge languages, kind marks, three empty states. |
| `03 · Shell and controls` | Five project rows, five sidebars, four headers, four toolbars, six buttons, four search/filter patterns. |
| `04 · Inspector and overlays` | Four inspector headers, edge rows, history rows, gate actions, release marks, three command palettes, three creation composers. |
| `05 · Screens` | All projects in Field Atlas and the Kinds editor in Signal Room. |
| `06 · Dependency flow` | The Colony graph laid out by dependency rank; v2 beta at the bottom right, the path highlighted, and a panel stating the layout rule. |

The data is invented. Lancelot is a stand-in for a real project: one phase, one milestone,
one open gate, one spike, two tasks, one decision, one release and a note.

## The four directions

| Direction | Voice | Best at | Risk |
| --- | --- | --- | --- |
| **A · Field Atlas** | Warm paper, ink and rust; Bricolage Grotesque; 1 px rules; details on the right. | A personal tool read every day. Calm, editorial, and the graph reads like a working map. | Can drift too close to a document if tables and agent feedback are not crisp. |
| **B · Signal Room** | Near-black, acid lime, Familjen Grotesk; command bar, narrow rail, CLI activity strip. | Agent-driven work: search, commands, status, and the sense that the CLI and window are one system. | Reads like an operations console; less inviting for a long personal session. |
| **C · Index** | Bright and dense, cobalt, Figtree; attention strip, left inspector, graph and table together. | The one-stop portfolio. You can see the shape and the rows at the same time. | The graph is narrow, and the left inspector is less conventional than a right one. |
| **D · Colony** | Warm cream, forest and tangerine, Atkinson Hyperlegible Next; project pills, chambers, dotted trails. | Character. It is the only direction that feels like *a studio* rather than a tracker. | Rounded chambers can read as a toy; dense metadata needs a firmer hand. |

No direction is final. The exploration exists to choose a voice and then combine pieces.

## Dependency flow (page 06)

The graph should not be laid out arbitrarily. It should be a **directed acyclic graph with
a dependency direction**:

- **Rank each node by its longest path to the selected release.** The release is the
  **sink** at the bottom right. With v2 beta selected, its prerequisites are all above and
  left.
- **x is rank; y is dependency depth.** A node sits to the right of the work that enables
  it and below the work that comes before it. There is **no time axis**: no months, no
  dates, no deadlines.
- **Hard edges move down and right.** A soft edge (`relates-to`, a note, an informed-by
  question) may cut back; draw it dashed and keep it visually quieter.
- **Selecting the release traces the path.** The critical path is highlighted; the inspector
  lists the direct prerequisites and the indirect tail.
- If the graph is too cyclic or too connected for the rank to read, the **Free** layout is
  the fallback. No force simulation.

The page shows one full screen (`E · Dependency cascade`) and the rule panel beside it.
The same rule works for a later lane view; the cascade is the more graph-like one.

## Recommendation

Use **D · Colony** as the leading direction. It is the one you reacted to, and it is the
only direction that feels like a studio rather than a tracker. Its chambers and project
pills give the dependency cascade a warmer face. Keep **A · Field Atlas** as the quiet
fallback if the rounded chambers start to feel too soft.

Borrow:

- **A's paper-calm rules and editorial hierarchy** inside the Colony shell.
- **C's attention strip and project table** for the All projects screen.
- **B's CLI strip and command field** for agent activity and quick navigation.

Typeface: **Atkinson Hyperlegible Next** carries D. If it feels too soft, **Familjen
Grotesk** keeps the density; do not add a second family.

## Component shortlist

| Piece | First pick | Why |
| --- | --- | --- |
| Node | D chamber, with a slightly tighter radius and padding | Kind mark, title and status pill in one soft-edged unit; no colour coding per kind and no date. |
| Selection | Accent border in the graph, filled `selection` in rows | The graph needs a crisp outline; a table row reads better filled. |
| Status | D pill for gate actions, dot plus label elsewhere | Colour is not the only signal; the pill is a control only where it changes something. |
| Edges | Solid for dependency, dashed for soft | Hard edges move down-right in the dependency layout; a soft edge may cut back. |
| Sidebar | D project pills in the top bar | It keeps the graph wide and makes the project switch one gesture; a two-line row returns if a sidebar is needed. |
| Header | D project bar and chamber header | Brand, projects, search, one primary action; the inspector repeats the chamber form. |
| Inspector | D chamber inspector | Kind, title, status, one primary action; prerequisites and history below. No dates. |
| Quick capture | C command line | Create a node without leaving the graph. The right panel is for the full form. |
| Command palette | A centered | Search and navigation without taking over the window; the header keeps a persistent search field. |
| List | A rows with C status pills | The complete accessible equivalent; columns Title, Kind, Status, Edges. |

The shortlist is a starting point, not a locked design system.

## Open range

- Dark mode: Signal Room proves it can be a first-class theme; the final app should keep
  light and dark without changing the layout.
- Dependency layout: the cascade is the leading graph mode. A Free/nudge mode can stay as a
  fallback for cyclic or highly connected graphs; the rank remains the default.
- Density: page 02 shows compact nodes and rows next to the paper card. The graph can
  switch density without a second design language.
- Empty states: blank plane, empty table and ghost graph are all shown; the first two are
  the most honest for this app.
- Lint: OpenPencil's accessibility preset flags the 10 px metadata labels and a few muted
  pairs at about 4.4:1. In production, set metadata to at least 12 px and darken the muted
  role; the exploration compresses labels to show density at 1440 px.

## Next

D · Colony plus the dependency cascade is the leading direction. The next pass is to take
D through the real graph content — kinds, gaps, gates and agents — and turn it into
`tokens.css` and the app's `/design` page. There are no dates or deadlines to design.
