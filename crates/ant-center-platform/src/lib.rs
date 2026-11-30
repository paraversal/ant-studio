//! OS effects behind traits, and the one data-directory rule shared by the app and CLI.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

pub trait Clock: Send + Sync {
    fn now_ms(&self) -> i64;
}

pub trait Opener: Send + Sync {
    fn open_path(&self, path: &Path) -> Result<(), String>;
}

pub trait Clipboard: Send + Sync {
    fn read_text(&self) -> Result<String, String>;
    fn write_text(&self, text: &str) -> Result<(), String>;
}

/// The directory that holds `ant.db`, `settings.json` and `backups/`.
///
/// The desktop bundle and the CLI must find the same file without guessing the Tauri
/// bundle identifier. The environment override wins; otherwise use a stable per-user
/// folder named for the app, not for the bundle.
pub fn data_dir() -> Result<PathBuf, String> {
    data_dir_with(|key| std::env::var(key))
}

fn data_dir_with(
    get: impl Fn(&str) -> Result<String, std::env::VarError>,
) -> Result<PathBuf, String> {
    let os = if cfg!(target_os = "macos") {
        OsKind::Macos
    } else if cfg!(windows) {
        OsKind::Windows
    } else {
        OsKind::Unix
    };
    data_dir_for(os, get)
}

#[derive(Clone, Copy)]
enum OsKind {
    Macos,
    Windows,
    Unix,
}

fn data_dir_for(
    os: OsKind,
    get: impl Fn(&str) -> Result<String, std::env::VarError>,
) -> Result<PathBuf, String> {
    if let Ok(path) = get("ANT_CENTER_DATA_DIR") {
        let path = path.trim().to_string();
        if !path.is_empty() {
            return Ok(PathBuf::from(path));
        }
    }
    if matches!(os, OsKind::Unix)
        && let Ok(xdg) = get("XDG_DATA_HOME")
    {
        let xdg = xdg.trim();
        if !xdg.is_empty() {
            return Ok(PathBuf::from(xdg).join("ant-center"));
        }
    }
    let home = get("HOME")
        .or_else(|_| get("USERPROFILE"))
        .map_err(|_| "HOME is not set; set ANT_CENTER_DATA_DIR".to_string())?;
    let base = match os {
        OsKind::Macos => PathBuf::from(home)
            .join("Library")
            .join("Application Support"),
        OsKind::Windows => PathBuf::from(home).join("AppData").join("Local"),
        OsKind::Unix => PathBuf::from(home).join(".local").join("share"),
    };
    Ok(base.join("ant-center"))
}

pub struct SystemClock;

impl Clock for SystemClock {
    fn now_ms(&self) -> i64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|elapsed| elapsed.as_millis() as i64)
            .unwrap_or(0)
    }
}

pub struct FixedClock(pub i64);

impl Clock for FixedClock {
    fn now_ms(&self) -> i64 {
        self.0
    }
}

#[derive(Default)]
pub struct FakeOpener {
    pub opened: Mutex<Vec<PathBuf>>,
}

impl Opener for FakeOpener {
    fn open_path(&self, path: &Path) -> Result<(), String> {
        self.opened
            .lock()
            .map_err(|_| "opener is busy".to_string())?
            .push(path.to_path_buf());
        Ok(())
    }
}

#[derive(Default)]
pub struct FakeClipboard {
    pub text: Mutex<String>,
}

impl Clipboard for FakeClipboard {
    fn read_text(&self) -> Result<String, String> {
        self.text
            .lock()
            .map(|text| text.clone())
            .map_err(|_| "clipboard is busy".to_string())
    }

    fn write_text(&self, text: &str) -> Result<(), String> {
        *self
            .text
            .lock()
            .map_err(|_| "clipboard is busy".to_string())? = text.to_string();
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used)]

    use super::*;

    #[test]
    fn data_dir_uses_the_override() {
        let resolved = data_dir_with(|key| match key {
            "ANT_CENTER_DATA_DIR" => Ok("/tmp/ant-center-test".to_string()),
            _ => Ok("/tmp/home".to_string()),
        })
        .unwrap();
        assert_eq!(resolved, PathBuf::from("/tmp/ant-center-test"));
    }

    #[test]
    fn data_dir_resolves_macos_and_linux_xdg() {
        let mac = data_dir_for(OsKind::Macos, |key| match key {
            "HOME" => Ok("/Users/ada".to_string()),
            _ => Err(std::env::VarError::NotPresent),
        })
        .unwrap();
        assert_eq!(
            mac,
            PathBuf::from("/Users/ada/Library/Application Support/ant-center")
        );

        let linux_default = data_dir_for(OsKind::Unix, |key| match key {
            "HOME" => Ok("/home/ada".to_string()),
            _ => Err(std::env::VarError::NotPresent),
        })
        .unwrap();
        assert_eq!(
            linux_default,
            PathBuf::from("/home/ada/.local/share/ant-center")
        );

        let linux_xdg = data_dir_for(OsKind::Unix, |key| match key {
            "XDG_DATA_HOME" => Ok("/var/lib/xdg".to_string()),
            _ => Err(std::env::VarError::NotPresent),
        })
        .unwrap();
        assert_eq!(linux_xdg, PathBuf::from("/var/lib/xdg/ant-center"));
    }

    #[test]
    fn fakes_record_effects() {
        let opener = FakeOpener::default();
        opener.open_path(Path::new("/tmp/notes")).unwrap();
        assert_eq!(opener.opened.lock().unwrap().len(), 1);

        let clipboard = FakeClipboard::default();
        clipboard.write_text("hello").unwrap();
        assert_eq!(clipboard.read_text().unwrap(), "hello");
    }
}
