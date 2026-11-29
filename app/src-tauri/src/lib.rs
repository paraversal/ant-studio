//! The Tauri shell: plugins, state, commands and generated bindings.

mod bindings;
mod commands;
mod state;

pub use bindings::export as export_bindings;
pub use commands::command_names;

use std::path::Path;

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_log::{RotationStrategy, Target, TargetKind, TimezoneStrategy};

pub fn run() {
    let ipc = commands::builder();

    let result = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            focus_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(ipc.invoke_handler())
        .setup(move |app| {
            let logs_dir = app.path().app_log_dir()?;
            app.handle().plugin(log_plugin(&logs_dir))?;
            app.manage(state::AppState::open());
            let handle = app.handle().clone();
            if let Ok(watcher) = kit_themes::watch(&kit_themes::ThemeDirs::from_env(), move |_| {
                let _ = handle.emit("themes-changed", ());
            }) {
                app.manage(ThemeWatcher(std::sync::Mutex::new(Some(watcher))));
            }
            ipc.mount_events(app);
            Ok(())
        })
        .run(tauri::generate_context!());

    if let Err(error) = result {
        eprintln!("ant-center: failed to start: {error}");
        std::process::exit(1);
    }
}

struct ThemeWatcher(#[allow(dead_code)] std::sync::Mutex<Option<kit_themes::ThemeWatcher>>);

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn log_plugin(logs_dir: &Path) -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri_plugin_log::Builder::new()
        .targets([
            Target::new(TargetKind::Stdout),
            Target::new(TargetKind::Folder {
                path: logs_dir.to_path_buf(),
                file_name: Some("ant-center".to_string()),
            }),
        ])
        .max_file_size(5_000_000)
        .rotation_strategy(RotationStrategy::KeepSome(5))
        .format(|out, message, record| {
            // Every line, also one from a dependency: no address or home folder in a log a
            // person may send along.
            out.finish(format_args!(
                "{} {} {}: {}",
                TimezoneStrategy::UseUtc.get_now(),
                record.level(),
                record.target(),
                kit_ipc::redact(&message.to_string())
            ))
        })
        .build()
}
