# Phase 0 — Brief, bootstrap and contract

Goal: a kit app that runs in this repo, a brief with no hidden assumptions, and the names
and data path every later phase depends on.

This phase is short because the plan already settles the shape. It is the phase where the
user's answers replace the plan's recommendations, and where the kit template enters the
repo without losing `.git` or `docs/plans/`.

## 0.1 Answer the brief

Use kit's `new-app` questions once, in one message. Do not invent an answer.

1. **What it does and for whom** — one sentence. The plan's version: a local development
   center for one person's apps, showing each app's milestones, gates, spikes and work.
2. **Platform** — desktop app. The plan chooses `tauri-svelte`; confirm.
3. **Name and slug** — the display name is **Ant Studio**; `ant-center` is the slug.
4. **Character** — a metaphor, three adjectives, and references. The plan's suggestion is
   a pinned field map, not a dashboard; the app must not feel like an enterprise tracker.
5. **Palette direction** — warm/cool, light/dark/both, a reference, or “you choose”.
6. **Typeface** — from kit's vetted list (`Bricolage Grotesque`, `Familjen Grotesk`,
   `Figtree`, `Atkinson Hyperlegible Next`). The template ships Figtree; use it only if
   the user accepts.
7. **Motion** — regular, playful in a few places, or big moments for rare finishes.
8. **Theme index** — follow `~/.config/themes`? Recommended for a desktop app, with the
   app's own look as the built-in choice.
9. **The first three screens** — recommended: All projects, a project's graph, a node's
   detail. Confirm the names the user uses.

Write the answers to `BRIEF.md` in the repo root. Anything unanswered goes under **Open**
with the question and what it blocks. Write `docs/design/README.md` from
`principles/app-design-template.md`; every section is an answer or **Open:** with the
question.

**Done when:** `BRIEF.md` exists, `docs/design/README.md` exists, and no Open item blocks
phase 1. Q2–Q3 from the plan index are answered or explicitly deferred with the plan's
recommended answer.

## 0.2 Generate the app with kit

Prerequisites: `kit` is on PATH and points at the kit checkout; the kit checkout is clean;
`bun`, `cargo` and `gh` work. At plan time `kit` resolved to `../kit`, kit was clean, and
`~/.local/bin` was first on PATH.

`kit new` refuses a destination that exists. This repo exists, so generate in a temporary
parent and copy the result in:

```sh
tmp="$(mktemp -d)"
kit new tauri-svelte ant-center \
  --name "Ant Studio" \
  --dir "$tmp" \
  --no-git \
  --no-install
cp -R "$tmp/ant-center/." .
rm -rf "$tmp"
bun install
bun run bindings
bun run verify
kit doctor
```

Notes:

- The display name is Ant Studio; the slug stays `ant-center`.
- Do not pass `--owner` by hand; `kit new` reads the GitHub login from `gh api user`. The
  bundle identifier becomes `io.github.<owner>.ant-center`. If the owner must be pinned,
  pass it explicitly and record why.
- `--no-git` is required: the repo already has a `.git`, and the generated app must not
  replace it.
- `--no-install` avoids copying `node_modules` out of the temp directory. The three
  commands after the copy do what the template's `after` list would have done.
- `cp -R "$tmp/ant-center/." .` merges with this repo. `.git` and `docs/plans/` are not in
  the generated app, so they survive. Check `git status --short` afterwards.
- If `kit new` fails, stop and report. Do not hand-edit around a broken template; the
  template's `verify` is the proof that the starting point is sound.
- Do not use `--allow-dirty`. If kit has uncommitted changes, commit them in kit (with the
  user's OK) or use a clean worktree. The lock points at a commit.
- The generated app still has the `items` example. Phase 1 replaces it. Do not build on
  `items`, its table, its components or its tests.
- A local `ui.fig` (or another design file) in this repo is the user's. Keep it; the
  template's `.gitignore` ignores `*.fig`, so it stays local. If it is the design
  reference, open it in phase 2 rather than inventing a look.

**Done when:** `bun run dev` opens the template window; `bun run dev:browser` works;
`bun run verify` and `kit doctor` pass; `git status` shows the generated files; `.git` is
the original repo.

## 0.3 Pin the names and the data path

Decide and record in `docs/DECISIONS.md`:

- display name and window title;
- CLI binary name (`ant`);
- bundle identifier (from `kit new`);
- data directory: `~/Library/Application Support/ant-center/` by default, with
  `ANT_CENTER_DATA_DIR` as the override;
- database file: `ant.db`.

The data directory is deliberately not Tauri's default app-data directory. The window and
the CLI must find the same file without guessing a bundle identifier, and the path should
be easy to back up. The app's state module and the CLI both call one function in
`crates/ant-center-platform`.

**Done when:** `docs/DECISIONS.md` has one row per name and path, and no code has hard-coded
a second copy.

## 0.4 Record the contract

The index and phase 1 already contain the first draft of the model and CLI. Before phase 1
builds them, move the parts that will outlive this plan into app docs:

- `docs/MODEL.md` — tables, fields, statuses and tones, default kinds and edge kinds,
  invariants, deletion rules.
- `docs/CLI.md` — commands, JSON envelope, exit codes, project resolution, agent rules,
  examples.
- `docs/DECISIONS.md` — D1–D16 as executed, with any user changes.

The plan is history. These docs are what a future agent reads.

**Done when:** `docs/MODEL.md` and `docs/CLI.md` have no open placeholders; `docs/CLI.md`
and `ant --agent-help` will be checked against each other in phase 1.

## Done when

- The kit app is in this repo and passes `bun run verify`, `kit doctor` and the dev
  browser check.
- `BRIEF.md`, `docs/design/README.md`, `docs/MODEL.md`, `docs/CLI.md` and
  `docs/DECISIONS.md` exist and agree with this plan.
- Q2–Q3 are answered or explicitly deferred; Q4–Q7 are scheduled for their phase.
- The repo still has its original `.git`, this plan under `docs/plans/`, and any local
  design file such as `ui.fig`.

## Risks

| Risk | Mitigation |
| --- | --- |
| kit changed since the plan, and the template differs | Read the new template's `AGENTS.md` and `kit list`; update this phase's paths in the progress file. The template's `verify` is the gate, not this plan's file list. |
| `kit new` copies into the wrong place | Use a fresh `mktemp -d`; print the destination; check `git status` before and after; never run `kit new` with `.` as `--dir`. |
| Design answers arrive late | Keep phase 0 open until Q2 is answered. A UI phase should not start with an invented palette or typeface. |
| The example feature is mistaken for the app | Phase 1 removes it in its first item. The progress file records the removal. |
