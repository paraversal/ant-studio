# Changelog

## 0.1.0

- Core SQLite store, forward-only migrations, and shared `ant` CLI (`init`, `project`,
  `kind`, `edge-kind`, `node`, `edge`, `graph`, `status`, `next`, `log`, `doctor`, `path`,
  `schema`).
- Graph workspace: project routes, Phase Panes (`contains`), folded cascade layout and
  manual positioning, complete list view, node inspector with **Last changes**, kinds
  editor, client-side filters, and live reload from CLI writes with a dirty-draft guard.
- Portfolio overview: active/attention counts, **Needs attention**, cross-project **Recent**
  feed, **Add from folder** discovery (`ant project discover`), and global `⌘K` command
  palette.
- Colony built-in dark/light theme and custom external theme support.
- Portable `ant export` / `ant import --replace --yes`, SQLite `VACUUM INTO` backups
  (manual, pre-migration, pre-delete, and daily on launch with 7 retained), `ant open`,
  and [`skills/ant/SKILL.md`](skills/ant/SKILL.md).
