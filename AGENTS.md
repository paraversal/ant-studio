# Ant Studio

A desktop development center for this person's apps: a typed, directed graph per project,
read and written by the window and the `ant` CLI from one SQLite database.

The app is generated from kit's `tauri-svelte` template. The example `items` feature is
gone; the graph lives in `crates/ant-center-core`, `crates/ant-center-store`,
`crates/ant-center-service` and `crates/ant-center-cli`. Phase 2 builds the graph
workspace; the all-projects screen remains the entry point.

## Commands

| Command | What |
| --- | --- |
| `bun run dev` | Tauri app with the Vite dev server |
| `bun run dev:browser` | bridge plus Vite, for a plain browser |
| `bun run bindings` | regenerate `app/src/lib/ipc/bindings.ts` |
| `bun run check` | Svelte and TypeScript checks |
| `bun run test` | Vitest |
| `bun run verify` | layers, frontend, Rust, `kit doctor`, `kit lint` |
| `bun run bundle` | universal `.app` and `.dmg` |
| `bun run release --no-tag` | the DMG the release workflow uploads |
| `bun run icon` | build the icon set from `assets/icon.png` |

`ant` is built with `cargo build -p ant-center-cli`; during development it can be symlinked
from `target/debug/ant` onto PATH.

## Layout

```
crates/ant-center-core/      graph domain, validation, default kinds; no I/O
crates/ant-center-store/     SQLite schema, migrations, one transaction per write
crates/ant-center-platform/  clock, fake OS effects, the shared data directory
crates/ant-center-service/   use cases, DTOs, events, settings and themes
crates/ant-center-cli/       the `ant` binary
crates/ant-center-bridge/    development bridge binary
app/                         SvelteKit SPA
app/src-tauri/               Tauri shell and thin commands
tools/export-bindings/       writes the Specta bindings
```

`crates/kit-ipc`, `crates/kit-themes`, `app/src/lib/kit/` and
`docs/design/principles/` are library code from kit. Do not edit them.

## Dependency rules

- core: no I/O, SQLite, Tauri, Specta or service.
- store: core and SQLite only; no Tauri, Specta, platform or service.
- platform: no Tauri, SQLite, store or service.
- service: no Tauri or HTTP.
- Tauri commands are thin wrappers over the service.
- `scripts/check-layers.sh` enforces it.

## Model rules agents must know

- No deadlines. No start/due dates, calendar or timeline. `created_at`, `updated_at` and
  `events.at` are audit only.
- A node's status must belong to its kind; a kind has a default that exists.
- Node keys are lowercase slugs, unique in the project. Use `ant node set` for an upsert.
- Edges are directed: `blocks` goes from blocker to blocked; `depends-on` from dependent to
  dependency. Both ends are nodes in the same project; no self-links.
- A used kind, edge kind or status cannot be deleted or removed.
- Every write records an event in the same transaction.

## Backend and frontend

- One write transaction per command; forward-only SQL in `migrations/`.
- Errors cross IPC as `AppError`; unexpected causes are logged and hidden.
- The data directory is `~/Library/Application Support/ant-center` (or
  `ANT_CENTER_DATA_DIR`); the database is `ant.db`.
- Svelte 5 runes only; tokens from `app/src/lib/styles/tokens.css`; no raw colours or sizes.
- `/design` is development-only and returns 404 in production.

## Testing and git

- Rust: `cargo test --workspace`; the store uses temporary files and the bridge command
  table is compared with the Tauri command list.
- Frontend: `bun run test`.
- `bun run verify` is the gate.
- Commit only when the user says so. Keep `kit.lock.json`.

## Tracking work in Ant Studio

- Read [`skills/ant/SKILL.md`](skills/ant/SKILL.md) and automatically keep this repository's graph updated when planning, implementing, finishing phases/steps, or reviewing code/UI.
- Run `ant --agent-help` and `ant schema --json` before writing; run `ant init` in the repo root.
- Pass `--actor agent:<name>` and `--json`, use existing project kinds when they fit, upsert planned/active nodes via `ant node set`, update statuses via `ant node status` as steps finish, log confirmed review findings, and report created/updated keys.
