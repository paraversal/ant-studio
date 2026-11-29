// kit:kit-themes@2.0.0 — library file, do not edit. Update with: kit update kit-themes
//! The user's global theme index: Base24 palettes, semantic roles, the choice and an
//! optional watcher. The spec is the `themes` skill in mood-engine.
//!
//! The crate reads themes and writes only `current.json` for an explicit "apply to all
//! apps" action. Every read tolerates missing or damaged files.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const ROLES: [&str; 16] = [
    "bg",
    "bg-inset",
    "surface",
    "surface-raised",
    "border",
    "selection",
    "fg",
    "fg-muted",
    "fg-subtle",
    "accent",
    "on-accent",
    "link",
    "info",
    "success",
    "warning",
    "error",
];

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub enum Variant {
    Dark,
    Light,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ThemeView {
    pub id: String,
    pub name: String,
    pub variant: Variant,
    /// Role → `#rrggbb`; a role the theme lacks is left out.
    pub roles: BTreeMap<String, String>,
    /// `base00`–`base17` → `#rrggbb`.
    pub palette: BTreeMap<String, String>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ThemeSelection {
    #[serde(default)]
    pub dark: Option<String>,
    #[serde(default)]
    pub light: Option<String>,
}

impl ThemeSelection {
    fn for_variant(&self, variant: Variant) -> Option<&str> {
        match variant {
            Variant::Dark => self.dark.as_deref(),
            Variant::Light => self.light.as_deref(),
        }
    }

    fn set(&mut self, variant: Variant, id: String) {
        match variant {
            Variant::Dark => self.dark = Some(id),
            Variant::Light => self.light = Some(id),
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ThemeIndex {
    /// Sorted by id, with damaged files left out.
    pub themes: Vec<ThemeView>,
    pub current: ThemeSelection,
    pub defaults: ThemeSelection,
}

/// Where the index and the global selection live.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ThemeDirs {
    pub themes: PathBuf,
    pub state: PathBuf,
}

impl ThemeDirs {
    /// `$THEMES_DIR`, else `$XDG_CONFIG_HOME/themes`, else `~/.config/themes`; state
    /// likewise from `$THEMES_STATE_DIR`, `$XDG_STATE_HOME/themes`, `~/.local/state/themes`.
    pub fn from_env() -> Self {
        let var = |name: &str| {
            std::env::var_os(name)
                .filter(|value| !value.is_empty())
                .map(PathBuf::from)
        };
        let home = var("HOME").unwrap_or_default();
        let themes = var("THEMES_DIR").unwrap_or_else(|| {
            var("XDG_CONFIG_HOME")
                .unwrap_or_else(|| home.join(".config"))
                .join("themes")
        });
        let state = var("THEMES_STATE_DIR").unwrap_or_else(|| {
            var("XDG_STATE_HOME")
                .unwrap_or_else(|| home.join(".local").join("state"))
                .join("themes")
        });
        Self { themes, state }
    }

    fn schemes(&self) -> PathBuf {
        self.themes.join("schemes")
    }

    fn current(&self) -> PathBuf {
        self.state.join("current.json")
    }

    fn scheme_files(&self) -> Vec<(String, PathBuf)> {
        let mut files: Vec<(String, PathBuf)> = fs::read_dir(self.schemes())
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|entry| {
                let path = entry.path();
                let id = path
                    .file_name()?
                    .to_str()?
                    .strip_suffix(".json")?
                    .to_owned();
                Some((id, path))
            })
            .collect();
        files.sort_by(|left, right| left.0.cmp(&right.0));
        files
    }

    /// Reads everything; missing and malformed files are left out rather than failing.
    pub fn read(&self) -> ThemeIndex {
        let defaults = read_json(&self.themes.join("roles.json"))
            .and_then(|value| string_map(&value))
            .unwrap_or_default();
        let themes = self
            .scheme_files()
            .into_iter()
            .filter_map(|(id, path)| parse_theme(&id, read_json(&path)?, &defaults))
            .collect();
        ThemeIndex {
            themes,
            current: read_selection(&self.current()),
            defaults: read_selection(&self.themes.join("defaults.json")),
        }
    }

    /// `read`, for a program that already has an index: a damaged file keeps what it had
    /// there, because a half-written save must not take away the theme an app is showing.
    pub fn read_after(&self, last: &ThemeIndex) -> ThemeIndex {
        let damaged = |path: &Path| path.exists() && read_json(path).is_none();
        let mut index = self.read();
        if damaged(&self.themes.join("defaults.json")) {
            index.defaults = last.defaults.clone();
        }
        if damaged(&self.current()) {
            index.current = last.current.clone();
        }
        if damaged(&self.themes.join("roles.json")) {
            index.themes = last.themes.clone();
            return index;
        }
        for (id, path) in self.scheme_files() {
            if !damaged(&path) || index.themes.iter().any(|theme| theme.id == id) {
                continue;
            }
            if let Some(theme) = last.themes.iter().find(|theme| theme.id == id) {
                index.themes.push(theme.clone());
            }
        }
        index.themes.sort_by(|left, right| left.id.cmp(&right.id));
        index
    }

    /// The folders whose events can change the index: the index's own, and the real one
    /// behind every symlinked file.
    #[cfg(feature = "watch")]
    fn watch_paths(&self) -> std::collections::BTreeSet<PathBuf> {
        let mut paths = std::collections::BTreeSet::from([
            self.themes.clone(),
            self.schemes(),
            self.state.clone(),
        ]);
        let files = [
            self.themes.join("roles.json"),
            self.themes.join("defaults.json"),
            self.current(),
        ];
        let schemes = self.scheme_files().into_iter().map(|(_, path)| path);
        for file in files.into_iter().chain(schemes) {
            if let Ok(real) = fs::canonicalize(&file)
                && let Some(parent) = real.parent()
            {
                paths.insert(parent.to_path_buf());
            }
        }
        paths
    }

    /// Write the selection into `current.json` atomically, merging its existing keys.
    pub fn write_current(&self, selection: &ThemeSelection) -> std::io::Result<()> {
        fs::create_dir_all(&self.state)?;
        let target = self.current();
        let mut merged = read_json(&target).unwrap_or_else(|| Value::Object(Default::default()));
        if !merged.is_object() {
            merged = Value::Object(Default::default());
        }
        if let Value::Object(map) = &mut merged {
            if let Some(dark) = &selection.dark {
                map.insert("dark".into(), Value::String(dark.clone()));
            }
            if let Some(light) = &selection.light {
                map.insert("light".into(), Value::String(light.clone()));
            }
        }
        let temporary = self
            .state
            .join(format!("current.{}.tmp", std::process::id()));
        fs::write(
            &temporary,
            format!("{}\n", serde_json::to_string_pretty(&merged)?),
        )?;
        fs::rename(temporary, target)
    }

    /// "Apply to all apps": write the theme's variant and id.
    pub fn apply_to_all(&self, theme: &ThemeView) -> std::io::Result<()> {
        let mut selection = ThemeSelection::default();
        selection.set(theme.variant, theme.id.clone());
        self.write_current(&selection)
    }
}

/// The spec's order. `saved` is an id, `"system"` or `None`.
pub fn choose_id<'a>(
    index: &'a ThemeIndex,
    saved: Option<&str>,
    appearance: Variant,
) -> Option<&'a str> {
    let has = |id: &str| index.themes.iter().any(|theme| theme.id == id);
    if let Some(id) = saved.filter(|id| *id != "system" && has(id)) {
        return index
            .themes
            .iter()
            .find(|theme| theme.id == id)
            .map(|theme| theme.id.as_str());
    }
    if let Some(id) = index.current.for_variant(appearance).filter(|id| has(id)) {
        return Some(id);
    }
    if let Some(id) = index.defaults.for_variant(appearance).filter(|id| has(id)) {
        return Some(id);
    }
    index.themes.first().map(|theme| theme.id.as_str())
}

pub fn choose<'a>(
    index: &'a ThemeIndex,
    saved: Option<&str>,
    appearance: Variant,
) -> Option<&'a ThemeView> {
    let id = choose_id(index, saved, appearance)?;
    index.themes.iter().find(|theme| theme.id == id)
}

fn read_json(path: &Path) -> Option<Value> {
    serde_json::from_str(&fs::read_to_string(path).ok()?).ok()
}

fn read_selection(path: &Path) -> ThemeSelection {
    read_json(path)
        .map(|value| selection(&value))
        .unwrap_or_default()
}

/// The ids in `current.json` or `defaults.json`; a bad key doesn't take the other with it.
fn selection(value: &Value) -> ThemeSelection {
    let id = |key: &str| value.get(key).and_then(Value::as_str).map(str::to_owned);
    ThemeSelection {
        dark: id("dark"),
        light: id("light"),
    }
}

fn string_map(value: &Value) -> Option<BTreeMap<String, String>> {
    Some(
        value
            .as_object()?
            .iter()
            .filter_map(|(key, value)| Some((key.clone(), value.as_str()?.to_owned())))
            .collect(),
    )
}

fn is_hex(value: &str) -> bool {
    value.len() == 7
        && value.starts_with('#')
        && value[1..]
            .chars()
            .all(|character| character.is_ascii_hexdigit())
}

fn parse_theme(id: &str, value: Value, defaults: &BTreeMap<String, String>) -> Option<ThemeView> {
    let palette: BTreeMap<String, String> = string_map(value.get("palette")?)?
        .into_iter()
        .filter(|(_, colour)| is_hex(colour))
        .map(|(slot, colour)| (slot, colour.to_ascii_lowercase()))
        .collect();
    let variant = serde_json::from_value(value.get("variant")?.clone()).ok()?;
    let mut mapping = defaults.clone();
    mapping.extend(value.get("roles").and_then(string_map).unwrap_or_default());
    let roles = mapping
        .into_iter()
        .filter_map(|(role, reference)| {
            let colour = if reference.starts_with('#') {
                Some(reference.to_ascii_lowercase()).filter(|colour| is_hex(colour))
            } else {
                palette.get(&reference).cloned()
            };
            Some((role, colour?))
        })
        .collect();
    let name = value
        .get("name")
        .and_then(Value::as_str)
        .filter(|name| !name.trim().is_empty())
        .map_or_else(|| id.to_owned(), str::to_owned);
    Some(ThemeView {
        id: id.to_owned(),
        name,
        variant,
        roles,
        palette,
    })
}

/// A running watch; dropping it ends the watch.
#[cfg(feature = "watch")]
pub struct ThemeWatcher {
    sender: std::sync::mpsc::Sender<Signal>,
}

#[cfg(feature = "watch")]
impl Drop for ThemeWatcher {
    fn drop(&mut self) {
        let _ = self.sender.send(Signal::Stop);
    }
}

#[cfg(feature = "watch")]
enum Signal {
    Event,
    Stop,
}

/// Watch the index and call `on_change` after 100 ms of quiet. A damaged file keeps its last
/// good state, and the callback is not called when a read has no themes left but the
/// previous read had some. The watched folders follow the index: a scheme that is a new
/// symlink has its real folder watched from then on.
#[cfg(feature = "watch")]
pub fn watch(
    dirs: &ThemeDirs,
    on_change: impl Fn(ThemeIndex) + Send + 'static,
) -> notify::Result<ThemeWatcher> {
    use notify::{RecursiveMode, Watcher};
    use std::sync::mpsc::{RecvTimeoutError, channel};
    use std::time::Duration;

    // The folder has to exist to be watched, or the first choice ever made goes unseen. A
    // read-only state folder only means its writes can't be seen.
    let _ = fs::create_dir_all(&dirs.state);
    let dirs = dirs.clone();
    let (sender, receiver) = channel();
    let events = sender.clone();
    let mut watcher = notify::recommended_watcher(move |_| {
        let _ = events.send(Signal::Event);
    })?;
    let mut watched = std::collections::BTreeSet::new();
    let mut last = dirs.read();
    let follow = move |watcher: &mut notify::RecommendedWatcher,
                       watched: &mut std::collections::BTreeSet<PathBuf>,
                       dirs: &ThemeDirs| {
        let wanted = dirs.watch_paths();
        for path in watched.difference(&wanted) {
            let _ = watcher.unwatch(path);
        }
        // A folder that doesn't exist yet stays out of the set, so it is tried again.
        *watched = wanted
            .into_iter()
            .filter(|path| {
                watched.contains(path) && path.exists()
                    || watcher.watch(path, RecursiveMode::NonRecursive).is_ok()
            })
            .collect();
    };
    follow(&mut watcher, &mut watched, &dirs);
    std::thread::spawn(move || {
        while let Ok(Signal::Event) = receiver.recv() {
            loop {
                match receiver.recv_timeout(Duration::from_millis(100)) {
                    Ok(Signal::Event) => {}
                    Err(RecvTimeoutError::Timeout) => break,
                    Ok(Signal::Stop) | Err(RecvTimeoutError::Disconnected) => return,
                }
            }
            follow(&mut watcher, &mut watched, &dirs);
            let next = dirs.read_after(&last);
            if next.themes.is_empty() && !last.themes.is_empty() {
                continue;
            }
            last = next.clone();
            on_change(next);
        }
    });
    Ok(ThemeWatcher { sender })
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used)]

    use std::path::PathBuf;

    use super::*;

    fn conformance() -> ThemeDirs {
        let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/conformance");
        ThemeDirs {
            themes: root,
            state: PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/conformance/state"),
        }
    }

    #[test]
    fn lists_valid_schemes_and_skips_broken() {
        let index = conformance().read();
        let ids: Vec<_> = index.themes.iter().map(|theme| theme.id.as_str()).collect();
        assert_eq!(ids, ["day", "extra", "masked", "night"]);
    }

    #[test]
    fn resolves_literals_slots_and_missing_roles() {
        let index = conformance().read();
        let night = index
            .themes
            .iter()
            .find(|theme| theme.id == "night")
            .unwrap();
        assert_eq!(night.roles["accent"], "#ff8a3d");
        assert_eq!(night.roles["fg-muted"], "#727a88");
        let day = index.themes.iter().find(|theme| theme.id == "day").unwrap();
        assert!(!day.roles.contains_key("info"));
    }

    fn cases() -> Value {
        serde_json::from_str(include_str!("../tests/conformance/cases.json")).unwrap()
    }

    #[test]
    fn chooses_every_conformance_case() {
        let base = conformance().read();
        let cases = cases();
        let cases = cases["cases"].as_array().unwrap();
        assert!(!cases.is_empty());
        for case in cases {
            let name = &case["name"];
            let mut index = base.clone();
            if case["empty"] == true {
                index = ThemeIndex::default();
            }
            if case["current"] != true {
                index.current = selection(&case["current"]);
            }
            if case["defaults"].is_object() {
                index.defaults = selection(&case["defaults"]);
            }
            let appearance = serde_json::from_value(case["appearance"].clone()).unwrap();
            assert_eq!(
                choose_id(&index, case["saved"].as_str(), appearance),
                case["expected"].as_str(),
                "{name}"
            );
        }
    }

    #[test]
    fn reads_every_conformance_scheme_and_selection() {
        let cases = cases();
        for case in cases["schemes"].as_array().unwrap() {
            let theme = parse_theme("x", case["scheme"].clone(), &BTreeMap::new());
            let got = theme.map_or(
                Value::Null,
                |theme| serde_json::json!({ "name": theme.name, "roles": theme.roles }),
            );
            assert_eq!(got, case["expected"], "{}", case["name"]);
        }
        for case in cases["selections"].as_array().unwrap() {
            let got = serde_json::to_value(selection(&case["input"])).unwrap();
            assert_eq!(got, case["expected"], "{}", case["name"]);
        }
        let index = conformance().read();
        for (id, roles) in cases["resolved"].as_object().unwrap() {
            let theme = index.themes.iter().find(|theme| theme.id == *id).unwrap();
            for (role, colour) in roles.as_object().unwrap() {
                assert_eq!(
                    Some(theme.roles[role].as_str()),
                    colour.as_str(),
                    "{id} {role}"
                );
            }
        }
    }

    /// A writable copy of the conformance index.
    fn copy() -> (tempfile::TempDir, ThemeDirs) {
        let temp = tempfile::TempDir::new().unwrap();
        let source = conformance();
        let dirs = ThemeDirs {
            themes: temp.path().join("themes"),
            state: temp.path().join("state"),
        };
        fs::create_dir_all(dirs.schemes()).unwrap();
        fs::create_dir_all(&dirs.state).unwrap();
        for name in ["roles.json", "defaults.json"] {
            fs::copy(source.themes.join(name), dirs.themes.join(name)).unwrap();
        }
        fs::copy(source.current(), dirs.current()).unwrap();
        for (id, path) in source.scheme_files() {
            fs::copy(path, dirs.schemes().join(format!("{id}.json"))).unwrap();
        }
        (temp, dirs)
    }

    #[test]
    fn a_half_written_file_keeps_what_was_there() {
        for file in [
            "schemes/night.json",
            "roles.json",
            "defaults.json",
            "current",
        ] {
            let (_temp, dirs) = copy();
            let before = dirs.read();
            let path = match file {
                "current" => dirs.current(),
                other => dirs.themes.join(other),
            };
            fs::write(path, "{ \"name\": ").unwrap();
            assert_ne!(dirs.read(), before, "{file}");
            assert_eq!(dirs.read_after(&before), before, "{file}");
        }
    }

    #[test]
    fn a_deleted_scheme_goes() {
        let (_temp, dirs) = copy();
        let before = dirs.read();
        fs::remove_file(dirs.schemes().join("night.json")).unwrap();
        let after = dirs.read_after(&before);
        assert!(after.themes.iter().all(|theme| theme.id != "night"));
        assert_eq!(after.themes.len(), before.themes.len() - 1);
    }

    #[cfg(feature = "watch")]
    #[test]
    fn watches_what_appears_later() {
        use std::sync::mpsc;
        use std::time::Duration;

        let (temp, dirs) = copy();
        fs::remove_dir_all(&dirs.state).unwrap();
        let (sender, receiver) = mpsc::channel();
        let watcher = watch(&dirs, move |index| {
            let _ = sender.send(index);
        })
        .unwrap();
        let expect = |what: &str, act: &dyn Fn(), seen: &dyn Fn(&ThemeIndex) -> bool| {
            std::thread::sleep(Duration::from_millis(300));
            while receiver.try_recv().is_ok() {}
            act();
            let deadline = std::time::Instant::now() + Duration::from_secs(5);
            while std::time::Instant::now() < deadline {
                match receiver.recv_timeout(Duration::from_secs(5)) {
                    Ok(index) if seen(&index) => return,
                    Ok(_) => {}
                    Err(_) => break,
                }
            }
            panic!("not seen: {what}");
        };
        let has = |index: &ThemeIndex, id: &str| index.themes.iter().any(|theme| theme.id == id);
        let elsewhere = temp.path().join("elsewhere");
        fs::create_dir_all(&elsewhere).unwrap();
        let night = fs::read_to_string(dirs.schemes().join("night.json")).unwrap();
        let real = elsewhere.join("linked.json");
        fs::write(&real, &night).unwrap();

        expect(
            "the first choice, in a state folder that did not exist",
            &|| dirs.apply_to_all(&dirs.read().themes[0]).unwrap(),
            &|index| index.current.light.as_deref() == Some("day"),
        );
        let added = dirs.schemes().join("added.json");
        expect(
            "an added scheme",
            &|| fs::write(&added, &night).unwrap(),
            &|index| has(index, "added"),
        );
        expect(
            "a removed scheme",
            &|| fs::remove_file(&added).unwrap(),
            &|index| !has(index, "added"),
        );
        #[cfg(unix)]
        {
            let link = dirs.schemes().join("linked.json");
            expect(
                "a new symlink",
                &|| std::os::unix::fs::symlink(&real, &link).unwrap(),
                &|index| has(index, "linked"),
            );
            expect(
                "an edit at the real path of that symlink",
                &|| fs::write(&real, night.replace("#ff8a3d", "#ff0000")).unwrap(),
                &|index| {
                    index
                        .themes
                        .iter()
                        .any(|theme| theme.id == "linked" && theme.roles["accent"] == "#ff0000")
                },
            );
        }
        drop(watcher);
    }

    #[test]
    fn writes_current_atomically_and_merges() {
        let temp = tempfile::TempDir::new().unwrap();
        let dirs = ThemeDirs {
            themes: temp.path().join("themes"),
            state: temp.path().join("state"),
        };
        fs::create_dir_all(dirs.schemes()).unwrap();
        let index = conformance().read();
        let night = index
            .themes
            .iter()
            .find(|theme| theme.id == "night")
            .unwrap();
        let day = index.themes.iter().find(|theme| theme.id == "day").unwrap();
        dirs.apply_to_all(night).unwrap();
        dirs.apply_to_all(day).unwrap();
        let value: Value =
            serde_json::from_str(&fs::read_to_string(dirs.current()).unwrap()).unwrap();
        assert_eq!(value["dark"], "night");
        assert_eq!(value["light"], "day");
    }

    #[cfg(feature = "watch")]
    #[test]
    fn watches_an_edited_scheme() {
        use std::sync::mpsc;
        use std::time::Duration;

        let temp = tempfile::TempDir::new().unwrap();
        let dirs = ThemeDirs {
            themes: temp.path().join("themes"),
            state: temp.path().join("state"),
        };
        fs::create_dir_all(dirs.themes.join("schemes")).unwrap();
        fs::create_dir_all(&dirs.state).unwrap();
        fs::write(dirs.themes.join("roles.json"), "{}").unwrap();
        fs::write(
            dirs.themes.join("schemes/day.json"),
            include_str!("../tests/conformance/schemes/day.json"),
        )
        .unwrap();
        let (sender, receiver) = mpsc::channel();
        let _watcher = watch(&dirs, move |index| {
            let _ = sender.send(index.themes.len());
        })
        .unwrap();
        fs::write(
            dirs.themes.join("schemes/day.json"),
            include_str!("../tests/conformance/schemes/day.json").replace("#f7f4ec", "#ffffff"),
        )
        .unwrap();
        let count = receiver.recv_timeout(Duration::from_secs(3)).unwrap();
        assert_eq!(count, 1);
    }
}
