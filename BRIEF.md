# Ant Studio

A local development center for one person's apps. Each project has a typed, directed graph
of milestones, gates, spikes, tasks, decisions, releases and notes; an agent or a person
updates the same graph from the `ant` CLI or the desktop window.

## Answers

- **What and for whom:** a development graph for one person's apps, read and written by
  the person and by agents.
- **Platform:** desktop app, generated from kit's `tauri-svelte` template.
- **Name and slug:** Ant Studio; `ant-center`.
- **Character:** a pinned field map on a studio workbench — calm, legible, workmanlike. It
  must not feel like an enterprise tracker or a dashboard.
- **Palette:** D · Colony is the leading direction: warm paper, forest, tangerine for
  attention. The bootstrapped shell still uses the template tokens until phase 2 installs
  the app's colours.
- **Type:** Atkinson Hyperlegible Next is the recommendation; the bootstrapped shell uses
  Figtree until phase 2 installs the chosen family.
- **Motion:** regular, with one small finish when a node is done.
- **Theme:** follow the system theme.
- **First screens:** Projects, one project's graph, one node's detail.
- **Deadlines:** none. There are no start or due dates, no calendar, no overdue state and
  no timeline. `created_at`, `updated_at` and event `at` are audit timestamps only.

## Open

None that blocks the model, store or CLI. Colour, type and the full graph workspace are
scheduled for phase 2.
