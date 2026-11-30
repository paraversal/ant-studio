#![allow(clippy::too_many_arguments)]
//! Thin command wrappers over the service. The bridge table must list the same names.

use ant_center_service::{
    core_statuses, AttentionDto, BackupDto, BackupsInfoDto, DiscoveredProjectDto, EdgeKindDto,
    EventDto, GraphDto, KindDto, NodeDto, NodeFilter, NodePatch, NodePositionDto, ProjectDto,
    SettingsDto, StatusDto,
};
use kit_ipc::AppError;
use kit_themes::ThemeIndex;
use tauri::State;

use crate::state::AppState;

#[tauri::command]
#[specta::specta]
pub fn projects_list(
    state: State<'_, AppState>,
    include_archived: Option<bool>,
) -> Result<Vec<ProjectDto>, AppError> {
    state.service()?.projects(include_archived.unwrap_or(false))
}

#[tauri::command]
#[specta::specta]
pub fn project_get(state: State<'_, AppState>, slug: String) -> Result<ProjectDto, AppError> {
    state.service()?.project(&slug)
}

#[tauri::command]
#[specta::specta]
pub fn projects_create(
    state: State<'_, AppState>,
    slug: String,
    name: String,
    path: Option<String>,
    description: String,
) -> Result<ProjectDto, AppError> {
    state
        .service()?
        .create_project(&slug, &name, path.as_deref(), &description, "app")
}

#[tauri::command]
#[specta::specta]
pub fn projects_update(
    state: State<'_, AppState>,
    slug: String,
    name: String,
    path: Option<String>,
    description: String,
) -> Result<ProjectDto, AppError> {
    state
        .service()?
        .update_project(&slug, &name, path.as_deref(), &description, "app")
}

#[tauri::command]
#[specta::specta]
pub fn projects_archive(
    state: State<'_, AppState>,
    slug: String,
    archived: bool,
) -> Result<ProjectDto, AppError> {
    state.service()?.archive_project(&slug, archived, "app")
}

#[tauri::command]
#[specta::specta]
pub fn projects_delete(
    state: State<'_, AppState>,
    slug: String,
    confirmed: bool,
) -> Result<(), AppError> {
    state.service()?.delete_project(&slug, confirmed, "app")
}

#[tauri::command]
#[specta::specta]
pub fn projects_discover(
    state: State<'_, AppState>,
    dir: String,
) -> Result<Vec<DiscoveredProjectDto>, AppError> {
    state.service()?.discover_projects(&dir)
}

#[tauri::command]
#[specta::specta]
pub fn graph_get(state: State<'_, AppState>, slug: String) -> Result<GraphDto, AppError> {
    state.service()?.graph(&slug)
}

#[tauri::command]
#[specta::specta]
pub fn nodes_list(
    state: State<'_, AppState>,
    slug: String,
    kind: Option<String>,
    status: Option<String>,
    attention: Option<bool>,
) -> Result<Vec<NodeDto>, AppError> {
    state.service()?.nodes(
        &slug,
        &NodeFilter {
            kind,
            status,
            attention: attention.unwrap_or(false),
        },
    )
}

#[tauri::command]
#[specta::specta]
pub fn node_get(
    state: State<'_, AppState>,
    slug: String,
    key: String,
) -> Result<NodeDto, AppError> {
    state.service()?.node(&slug, &key)
}

#[tauri::command]
#[specta::specta]
pub fn kinds_list(state: State<'_, AppState>, project: String) -> Result<Vec<KindDto>, AppError> {
    state.service()?.kinds(&project)
}

#[tauri::command]
#[specta::specta]
pub fn kind_create(
    state: State<'_, AppState>,
    project: String,
    slug: String,
    label: String,
    icon: String,
    statuses: Vec<StatusDto>,
    default_status: String,
    position: i64,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.create_kind(
        &project,
        &slug,
        &label,
        &icon,
        &core_statuses(&statuses)?,
        &default_status,
        position,
        "app",
    )?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn kind_update(
    state: State<'_, AppState>,
    project: String,
    kind: String,
    label: String,
    icon: String,
    statuses: Vec<StatusDto>,
    default_status: String,
    position: i64,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.update_kind(
        &project,
        &kind,
        &label,
        &icon,
        &core_statuses(&statuses)?,
        &default_status,
        position,
        "app",
    )?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn kind_delete(
    state: State<'_, AppState>,
    project: String,
    kind: String,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.delete_kind(&project, &kind, "app")?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn edge_kinds_list(
    state: State<'_, AppState>,
    project: String,
) -> Result<Vec<EdgeKindDto>, AppError> {
    state.service()?.edge_kinds(&project)
}

#[tauri::command]
#[specta::specta]
pub fn edge_kind_create(
    state: State<'_, AppState>,
    project: String,
    slug: String,
    label: String,
    inverse_label: String,
    style: String,
    position: i64,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.create_edge_kind(
        &project,
        &slug,
        &label,
        &inverse_label,
        &style,
        position,
        "app",
    )?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn edge_kind_update(
    state: State<'_, AppState>,
    project: String,
    kind: String,
    label: String,
    inverse_label: String,
    style: String,
    position: i64,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.update_edge_kind(
        &project,
        &kind,
        &label,
        &inverse_label,
        &style,
        position,
        "app",
    )?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn edge_kind_delete(
    state: State<'_, AppState>,
    project: String,
    kind: String,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.delete_edge_kind(&project, &kind, "app")?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn node_set(
    state: State<'_, AppState>,
    project: String,
    key: String,
    kind: Option<String>,
    title: Option<String>,
    body: Option<String>,
    status: Option<String>,
    x: Option<f64>,
    y: Option<f64>,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.node_set(
        &project,
        &key,
        &NodePatch {
            kind,
            title,
            body,
            status,
            x,
            y,
        },
        "app",
    )?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn node_status(
    state: State<'_, AppState>,
    project: String,
    key: String,
    status: String,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.set_node_status(&project, &key, &status, "app")?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn node_position(
    state: State<'_, AppState>,
    project: String,
    key: String,
    x: Option<f64>,
    y: Option<f64>,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.set_node_position(&project, &key, x, y, "app")?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn node_positions(
    state: State<'_, AppState>,
    project: String,
    positions: Vec<NodePositionDto>,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.set_node_positions(&project, &positions, "app")?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn node_delete(
    state: State<'_, AppState>,
    project: String,
    key: String,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.delete_node(&project, &key, "app")?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn edge_add(
    state: State<'_, AppState>,
    project: String,
    from: String,
    to: String,
    kind: String,
    note: String,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.edge_add(&project, &from, &to, &kind, &note, "app")?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn edge_remove(
    state: State<'_, AppState>,
    project: String,
    from: String,
    to: String,
    kind: String,
) -> Result<GraphDto, AppError> {
    let service = state.service()?;
    service.edge_remove(&project, &from, &to, &kind, "app")?;
    service.graph(&project)
}

#[tauri::command]
#[specta::specta]
pub fn attention_list(
    state: State<'_, AppState>,
    slug: Option<String>,
) -> Result<Vec<AttentionDto>, AppError> {
    state.service()?.attention(slug.as_deref())
}

#[tauri::command]
#[specta::specta]
pub fn events_recent(
    state: State<'_, AppState>,
    slug: Option<String>,
    limit: Option<i64>,
) -> Result<Vec<EventDto>, AppError> {
    state
        .service()?
        .events(slug.as_deref(), limit.unwrap_or(20))
}

#[tauri::command]
#[specta::specta]
pub fn node_events(
    state: State<'_, AppState>,
    slug: String,
    key: String,
    limit: Option<i64>,
) -> Result<Vec<EventDto>, AppError> {
    state
        .service()?
        .node_events(&slug, &key, limit.unwrap_or(5))
}

#[tauri::command]
#[specta::specta]
pub fn db_version(state: State<'_, AppState>) -> Result<i64, AppError> {
    state.service()?.db_version()
}

#[tauri::command]
#[specta::specta]
pub fn backups_info(state: State<'_, AppState>) -> Result<BackupsInfoDto, AppError> {
    state.service()?.backups_info()
}

#[tauri::command]
#[specta::specta]
pub fn backup_create(state: State<'_, AppState>) -> Result<BackupDto, AppError> {
    state.service()?.backup(None)
}

#[tauri::command]
#[specta::specta]
pub fn settings_get(state: State<'_, AppState>) -> Result<SettingsDto, AppError> {
    state.service()?.get_settings()
}

#[tauri::command]
#[specta::specta]
pub fn settings_set(
    state: State<'_, AppState>,
    settings: SettingsDto,
) -> Result<SettingsDto, AppError> {
    state.service()?.set_settings(settings)
}

#[tauri::command]
#[specta::specta]
pub fn themes_list(state: State<'_, AppState>) -> Result<ThemeIndex, AppError> {
    Ok(state.service()?.themes())
}

#[tauri::command]
#[specta::specta]
pub fn themes_apply_all(state: State<'_, AppState>, id: String) -> Result<ThemeIndex, AppError> {
    state.service()?.apply_to_all(&id)
}

pub fn command_names() -> &'static [&'static str] {
    ant_center_service::COMMANDS
}

pub fn builder() -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new()
        .error_handling(tauri_specta::ErrorHandlingMode::Result)
        .commands(tauri_specta::collect_commands![
            projects_list,
            project_get,
            projects_create,
            projects_update,
            projects_archive,
            projects_delete,
            projects_discover,
            graph_get,
            nodes_list,
            node_get,
            kinds_list,
            kind_create,
            kind_update,
            kind_delete,
            edge_kinds_list,
            edge_kind_create,
            edge_kind_update,
            edge_kind_delete,
            node_set,
            node_status,
            node_position,
            node_positions,
            node_delete,
            edge_add,
            edge_remove,
            attention_list,
            events_recent,
            node_events,
            db_version,
            backups_info,
            backup_create,
            settings_get,
            settings_set,
            themes_list,
            themes_apply_all,
        ])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bridge_and_shell_list_the_same_commands() {
        assert_eq!(ant_center_bridge::COMMANDS, command_names());
    }

    #[test]
    fn the_list_is_what_the_builder_collects() {
        let source = include_str!("commands.rs");
        let collected: Vec<&str> = source
            .split_once("collect_commands![")
            .and_then(|(_, rest)| rest.split_once(']'))
            .map(|(names, _)| names.split(',').map(str::trim).collect())
            .unwrap_or_default();
        let collected: Vec<&str> = collected
            .into_iter()
            .filter(|name| !name.is_empty())
            .collect();
        assert_eq!(collected, command_names());
    }
}
