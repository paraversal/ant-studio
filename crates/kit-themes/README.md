<!-- kit:kit-themes@2.0.0 — library file, do not edit. Update with: kit update kit-themes -->
# kit-themes

Reads the user's global theme index (`~/.config/themes`): Base24 palettes with the semantic
role contract, the "System" choice in `~/.local/state/themes/current.json`, and an optional
watcher for live reload. The source of truth is the `themes` skill in mood-engine.

`kit-themes` never writes theme files. The only write is `current.json` from an explicit
"apply to all apps" action, and it is atomic (a temp file, then a rename).

```rust
let dirs = ThemeDirs::from_env();
let index = dirs.read();
let theme = choose(&index, Some("system"), Variant::Dark);
```

With the `watch` feature, `watch(&dirs, |index| …)` calls back after 100 ms of quiet. It
watches the real paths behind symlinks and the directories, and leaves the last good index
in place while a file is half written. The `specta` feature derives the binding types.
