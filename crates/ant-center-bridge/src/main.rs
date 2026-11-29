//! The browser development bridge for Ant Studio.

use std::error::Error;
use std::path::PathBuf;
use std::sync::Arc;

use kit_ipc::bridge::{Events, serve};
use ant_center_bridge::dispatch;
use ant_center_platform::SystemClock;
use ant_center_service::Service;

fn main() -> Result<(), Box<dyn Error + Send + Sync>> {
    let port = std::env::var("ANT_CENTER_BRIDGE_PORT").unwrap_or_else(|_| "5174".to_string());
    let data_dir = std::env::var("ANT_CENTER_DATA_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from(".dev-data"));
    let service = Arc::new(Service::open(&data_dir, Arc::new(SystemClock))?);
    println!(
        "bridge on http://127.0.0.1:{port}, data in {}",
        data_dir.display()
    );
    serve(
        format!("127.0.0.1:{port}"),
        move |command, args| dispatch(&service, command, &args),
        Events::new(),
    )
}
