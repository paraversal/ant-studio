<!-- kit:kit-themes@2.0.0 — library file, do not edit. Update with: kit update kit-themes -->
# Theme conformance

The same files serve the TypeScript reader and the Rust crate. A step from the
`themes` skill's reader algorithm, and the cases that cover it:

1. Locate the directories: `THEMES_DIR`, `XDG_CONFIG_HOME/themes`, `~/.config/themes`;
   state likewise. Tested in `node.test.ts` and `kit-themes`'s `dirs` tests.
2. List `schemes/*.json`, sorted by id; skip bad files. `broken.json` is skipped; the
   other four are listed.
3. Merge `roles.json` with the theme's roles; resolve literals and slots; leave an
   unresolvable role out. `night` has a literal accent; `day` has no `base0C`, so
   `info` is left for the app's own value; unknown roles are ignored.
4. Choose the saved id, then `current.json[appearance]`, then
   `defaults.json[appearance]`, then the first theme, then the app fallback.
   `cases.json` covers each step; the empty index case covers the fallback.
5. Persist the id, not colours: the template's settings tests cover this.
6. Watch the real paths, directories, and keep the last good theme. The TypeScript and
   Rust watcher tests edit a symlinked scheme, add/remove a file and write a half file.
