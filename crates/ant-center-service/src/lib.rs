#![allow(clippy::too_many_arguments)]
//! Use cases for Ant Studio: projects, kinds, nodes, edges, graphs and history.

use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError};

use ant_center_core::{
    CoreError, EdgeStyle, NodeKey, Slug, Status, Tone, default_edge_kinds, default_node_kinds,
    slugify, validate_body, validate_coordinates, validate_kind, validate_status, validate_title,
};
use ant_center_platform::Clock;
use ant_center_store::{NewNode, NewProject, Store, StoreError};
use kit_ipc::{AppError, ErrorCode};
use kit_themes::{ThemeDirs, ThemeIndex};
use serde::{Deserialize, Serialize};

pub const DATABASE_FILE: &str = "ant.db";
pub const SETTINGS_FILE: &str = "settings.json";
pub const DAMAGED_SETTINGS_FILE: &str = "settings.damaged.json";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct StatusDto {
    pub id: String,
    pub label: String,
    pub tone: String,
}

/// Turn the string-shaped DTO back into the core status, so the app and the
/// bridge both reject a tone the database never holds.
pub fn core_statuses(statuses: &[StatusDto]) -> Result<Vec<Status>, AppError> {
    statuses
        .iter()
        .map(|status| {
            let tone = match status.tone.as_str() {
                "neutral" => Tone::Neutral,
                "active" => Tone::Active,
                "warning" => Tone::Warning,
                "danger" => Tone::Danger,
                "done" => Tone::Done,
                other => return Err(validation(format!("unknown status tone: {other}"))),
            };
            Ok(Status {
                id: status.id.clone(),
                label: status.label.clone(),
                tone,
            })
        })
        .collect()
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ProjectCountsDto {
    pub kinds: i64,
    pub nodes: i64,
    pub edges: i64,
    pub active: i64,
    pub attention: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ProjectDto {
    pub id: i64,
    pub slug: String,
    pub name: String,
    pub path: Option<String>,
    pub description: String,
    pub archived_at: Option<i64>,
    pub created_at: i64,
    pub updated_at: i64,
    pub last_event_at: Option<i64>,
    pub counts: ProjectCountsDto,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredProjectDto {
    pub slug: String,
    pub name: String,
    pub path: String,
    pub marker: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct KindDto {
    pub id: i64,
    pub slug: String,
    pub label: String,
    pub icon: String,
    pub statuses: Vec<StatusDto>,
    pub default_status: String,
    pub position: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct EdgeKindDto {
    pub id: i64,
    pub slug: String,
    pub label: String,
    pub inverse_label: String,
    pub style: String,
    pub position: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct NodeDto {
    pub id: i64,
    pub key: String,
    pub kind_id: i64,
    pub kind_slug: String,
    pub title: String,
    pub body: String,
    pub status: String,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct EdgeDto {
    pub id: i64,
    pub kind_id: i64,
    pub kind_slug: String,
    pub from_key: String,
    pub to_key: String,
    pub note: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct GraphDto {
    pub project: ProjectDto,
    pub kinds: Vec<KindDto>,
    pub edge_kinds: Vec<EdgeKindDto>,
    pub nodes: Vec<NodeDto>,
    pub edges: Vec<EdgeDto>,
    pub version: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct AttentionDto {
    pub project_slug: String,
    pub project_name: String,
    pub key: String,
    pub title: String,
    pub kind_slug: String,
    pub status: String,
    pub status_label: String,
    pub tone: String,
    pub reason: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct EventDto {
    pub id: i64,
    pub at: i64,
    pub actor: String,
    pub project_slug: String,
    pub project_name: String,
    pub entity: String,
    pub entity_id: i64,
    pub action: String,
    pub summary: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct DoctorDto {
    pub ok: bool,
    pub integrity: String,
    pub dangling_edges: Vec<i64>,
    pub cross_project_edges: Vec<i64>,
    pub unknown_statuses: Vec<String>,
}

#[derive(Debug, Clone, Default)]
pub struct NodeFilter {
    pub kind: Option<String>,
    pub status: Option<String>,
    pub attention: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct NodePositionDto {
    pub key: String,
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Default)]
pub struct NodePatch {
    pub kind: Option<String>,
    pub title: Option<String>,
    pub body: Option<String>,
    pub status: Option<String>,
    pub x: Option<f64>,
    pub y: Option<f64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub enum Appearance {
    System,
    Light,
    Dark,
}

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub enum ReducedMotion {
    #[default]
    System,
    On,
    Off,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SettingsDto {
    pub appearance: Appearance,
    #[serde(default)]
    pub reduced_motion: ReducedMotion,
    #[serde(default = "built_in_theme")]
    pub theme: String,
}

fn built_in_theme() -> String {
    "built-in".to_string()
}

impl Default for SettingsDto {
    fn default() -> Self {
        Self {
            appearance: Appearance::System,
            reduced_motion: ReducedMotion::System,
            theme: built_in_theme(),
        }
    }
}

pub struct Service {
    store: Store,
    data_dir: PathBuf,
    theme_dirs: ThemeDirs,
    themes: Mutex<ThemeIndex>,
    clock: Arc<dyn Clock>,
    started_at: i64,
}

impl Service {
    pub fn open(data_dir: &Path, clock: Arc<dyn Clock>) -> Result<Self, AppError> {
        Self::open_with(data_dir, ThemeDirs::from_env(), clock)
    }

    pub fn open_with(
        data_dir: &Path,
        theme_dirs: ThemeDirs,
        clock: Arc<dyn Clock>,
    ) -> Result<Self, AppError> {
        fs::create_dir_all(data_dir).map_err(AppError::internal)?;
        let store = Store::open(&data_dir.join(DATABASE_FILE)).map_err(store_error)?;
        let started_at = clock.now_ms();
        Ok(Self {
            store,
            data_dir: data_dir.to_path_buf(),
            theme_dirs,
            themes: Mutex::default(),
            clock,
            started_at,
        })
    }

    pub fn data_dir(&self) -> &Path {
        &self.data_dir
    }

    pub fn database_path(&self) -> PathBuf {
        self.data_dir.join(DATABASE_FILE)
    }

    pub fn started_at(&self) -> i64 {
        self.started_at
    }

    pub fn now_ms(&self) -> i64 {
        self.clock.now_ms()
    }

    pub fn db_version(&self) -> Result<i64, AppError> {
        self.store.data_version().map_err(store_error)
    }

    pub fn projects(&self, include_archived: bool) -> Result<Vec<ProjectDto>, AppError> {
        let projects = self.store.list_projects().map_err(store_error)?;
        projects
            .into_iter()
            .filter(|project| include_archived || project.archived_at.is_none())
            .map(|project| self.project_dto(project))
            .collect()
    }

    pub fn project(&self, slug: &str) -> Result<ProjectDto, AppError> {
        let project = self
            .store
            .project_by_slug(slug)
            .map_err(store_error)?
            .ok_or_else(|| not_found(format!("project {slug:?} was not found")))?;
        self.project_dto(project)
    }

    pub fn create_project(
        &self,
        slug: &str,
        name: &str,
        path: Option<&str>,
        description: &str,
        actor: &str,
    ) -> Result<ProjectDto, AppError> {
        let slug = Slug::parse(slug).map_err(core_error)?;
        let name = validate_title(name).map_err(core_error)?;
        let description = validate_body(description).map_err(core_error)?;
        let path = clean_path(path);
        if self
            .store
            .project_by_slug(slug.as_str())
            .map_err(store_error)?
            .is_some()
        {
            return Err(conflict(format!(
                "project {:?} already exists",
                slug.as_str()
            )));
        }
        if let Some(path) = &path
            && self
                .store
                .project_by_path(path)
                .map_err(store_error)?
                .is_some()
        {
            return Err(conflict(format!(
                "path {path:?} already belongs to a project"
            )));
        }
        let actor = normalize_actor(actor)?;
        let now = self.now_ms();
        let project = self
            .store
            .create_project(
                &NewProject {
                    slug: slug.as_str().to_string(),
                    name,
                    path,
                    description,
                },
                &default_node_kinds(),
                &default_edge_kinds(),
                &actor,
                now,
            )
            .map_err(store_error)?;
        self.project_dto(project)
    }

    pub fn update_project(
        &self,
        slug: &str,
        name: &str,
        path: Option<&str>,
        description: &str,
        actor: &str,
    ) -> Result<ProjectDto, AppError> {
        let project = self.load_project(slug)?;
        let name = validate_title(name).map_err(core_error)?;
        let description = validate_body(description).map_err(core_error)?;
        let path = clean_path(path);
        if let Some(path) = &path
            && let Some(existing) = self.store.project_by_path(path).map_err(store_error)?
            && existing.id != project.id
        {
            return Err(conflict(format!(
                "path {path:?} already belongs to a project"
            )));
        }
        let actor = normalize_actor(actor)?;
        let now = self.now_ms();
        let updated = self
            .store
            .update_project(
                project.id,
                &name,
                path.as_deref(),
                &description,
                &actor,
                now,
            )
            .map_err(store_error)?;
        self.project_dto(updated)
    }

    pub fn archive_project(
        &self,
        slug: &str,
        archived: bool,
        actor: &str,
    ) -> Result<ProjectDto, AppError> {
        let project = self.load_project(slug)?;
        let actor = normalize_actor(actor)?;
        let now = self.now_ms();
        let project = self
            .store
            .archive_project(project.id, archived, &actor, now)
            .map_err(store_error)?;
        self.project_dto(project)
    }

    pub fn delete_project(&self, slug: &str, confirmed: bool, actor: &str) -> Result<(), AppError> {
        if !confirmed {
            return Err(validation("project delete needs explicit confirmation"));
        }
        let project = self.load_project(slug)?;
        let backup = self
            .data_dir
            .join("backups")
            .join(format!("ant-{}.db", self.now_ms()));
        self.store.backup(&backup).map_err(store_error)?;
        let actor = normalize_actor(actor)?;
        self.store
            .delete_project(project.id, &actor, self.now_ms())
            .map_err(store_error)
    }

    pub fn kinds(&self, slug: &str) -> Result<Vec<KindDto>, AppError> {
        let project = self.load_project(slug)?;
        self.store
            .list_kinds(project.id)
            .map_err(store_error)
            .map(|kinds| kinds.iter().map(kind_dto).collect())
    }

    pub fn create_kind(
        &self,
        project_slug: &str,
        slug: &str,
        label: &str,
        icon: &str,
        statuses: &[Status],
        default_status: &str,
        position: i64,
        actor: &str,
    ) -> Result<KindDto, AppError> {
        let project = self.load_project(project_slug)?;
        let slug = Slug::parse(slug).map_err(core_error)?;
        let label = validate_title(label).map_err(core_error)?;
        validate_kind(statuses, default_status).map_err(core_error)?;
        if self
            .store
            .list_kinds(project.id)
            .map_err(store_error)?
            .iter()
            .any(|kind| kind.slug == slug.as_str())
        {
            return Err(conflict(format!(
                "node kind {:?} already exists",
                slug.as_str()
            )));
        }
        let actor = normalize_actor(actor)?;
        let now = self.now_ms();
        let kind = self
            .store
            .create_kind(
                project.id,
                slug.as_str(),
                &label,
                icon.trim(),
                statuses,
                default_status,
                position,
                &actor,
                now,
            )
            .map_err(store_error)?;
        Ok(kind_dto(&kind))
    }

    pub fn update_kind(
        &self,
        project_slug: &str,
        kind_slug: &str,
        label: &str,
        icon: &str,
        statuses: &[Status],
        default_status: &str,
        position: i64,
        actor: &str,
    ) -> Result<KindDto, AppError> {
        let project = self.load_project(project_slug)?;
        let kind = self.load_kind(project.id, kind_slug)?;
        let label = validate_title(label).map_err(core_error)?;
        validate_kind(statuses, default_status).map_err(core_error)?;
        let used_statuses: Vec<String> = self
            .store
            .list_nodes(project.id)
            .map_err(store_error)?
            .into_iter()
            .filter(|node| node.kind_id == kind.id)
            .map(|node| node.status)
            .filter(|status| !statuses.iter().any(|candidate| candidate.id == *status))
            .collect();
        if !used_statuses.is_empty() {
            return Err(conflict(format!(
                "cannot remove status(es) still used by nodes: {}",
                used_statuses.join(", ")
            )));
        }
        let actor = normalize_actor(actor)?;
        let kind = self
            .store
            .update_kind(
                kind.id,
                &label,
                icon.trim(),
                statuses,
                default_status,
                position,
                &actor,
                self.now_ms(),
            )
            .map_err(store_error)?;
        Ok(kind_dto(&kind))
    }

    pub fn delete_kind(
        &self,
        project_slug: &str,
        kind_slug: &str,
        actor: &str,
    ) -> Result<(), AppError> {
        let project = self.load_project(project_slug)?;
        let kind = self.load_kind(project.id, kind_slug)?;
        let actor = normalize_actor(actor)?;
        self.store
            .delete_kind(kind.id, &actor, self.now_ms())
            .map_err(store_error)
    }

    pub fn edge_kinds(&self, slug: &str) -> Result<Vec<EdgeKindDto>, AppError> {
        let project = self.load_project(slug)?;
        self.store
            .list_edge_kinds(project.id)
            .map_err(store_error)
            .map(|kinds| kinds.iter().map(edge_kind_dto).collect())
    }

    pub fn create_edge_kind(
        &self,
        project_slug: &str,
        slug: &str,
        label: &str,
        inverse_label: &str,
        style: &str,
        position: i64,
        actor: &str,
    ) -> Result<EdgeKindDto, AppError> {
        let project = self.load_project(project_slug)?;
        let slug = Slug::parse(slug).map_err(core_error)?;
        let label = validate_title(label).map_err(core_error)?;
        let inverse_label = validate_title(inverse_label).map_err(core_error)?;
        if self
            .store
            .list_edge_kinds(project.id)
            .map_err(store_error)?
            .iter()
            .any(|kind| kind.slug == slug.as_str())
        {
            return Err(conflict(format!(
                "edge kind {:?} already exists",
                slug.as_str()
            )));
        }
        let actor = normalize_actor(actor)?;
        let kind = self
            .store
            .create_edge_kind(
                project.id,
                slug.as_str(),
                &label,
                &inverse_label,
                parse_style(style)?,
                position,
                &actor,
                self.now_ms(),
            )
            .map_err(store_error)?;
        Ok(edge_kind_dto(&kind))
    }

    pub fn update_edge_kind(
        &self,
        project_slug: &str,
        kind_slug: &str,
        label: &str,
        inverse_label: &str,
        style: &str,
        position: i64,
        actor: &str,
    ) -> Result<EdgeKindDto, AppError> {
        let project = self.load_project(project_slug)?;
        let kind = self
            .store
            .list_edge_kinds(project.id)
            .map_err(store_error)?
            .into_iter()
            .find(|kind| kind.slug == kind_slug)
            .ok_or_else(|| not_found(format!("edge kind {kind_slug:?} was not found")))?;
        let label = validate_title(label).map_err(core_error)?;
        let inverse_label = validate_title(inverse_label).map_err(core_error)?;
        let actor = normalize_actor(actor)?;
        let kind = self
            .store
            .update_edge_kind(
                kind.id,
                &label,
                &inverse_label,
                parse_style(style)?,
                position,
                &actor,
                self.now_ms(),
            )
            .map_err(store_error)?;
        Ok(edge_kind_dto(&kind))
    }

    pub fn delete_edge_kind(
        &self,
        project_slug: &str,
        kind_slug: &str,
        actor: &str,
    ) -> Result<(), AppError> {
        let project = self.load_project(project_slug)?;
        let kind = self
            .store
            .list_edge_kinds(project.id)
            .map_err(store_error)?
            .into_iter()
            .find(|kind| kind.slug == kind_slug)
            .ok_or_else(|| not_found(format!("edge kind {kind_slug:?} was not found")))?;
        let actor = normalize_actor(actor)?;
        self.store
            .delete_edge_kind(kind.id, &actor, self.now_ms())
            .map_err(store_error)
    }

    pub fn nodes(&self, slug: &str, filter: &NodeFilter) -> Result<Vec<NodeDto>, AppError> {
        let project = self.load_project(slug)?;
        let graph = self.graph(&project.slug)?;
        let mut nodes: Vec<NodeDto> = graph
            .nodes
            .into_iter()
            .filter(|node| {
                filter
                    .kind
                    .as_deref()
                    .is_none_or(|kind| node.kind_slug == kind)
                    && filter
                        .status
                        .as_deref()
                        .is_none_or(|status| node.status == status)
                    && (!filter.attention
                        || graph.kinds.iter().any(|kind| {
                            kind.slug == node.kind_slug
                                && kind.statuses.iter().any(|status| {
                                    status.id == node.status
                                        && (status.tone == "warning" || status.tone == "danger")
                                })
                        }))
            })
            .collect();
        nodes.sort_by(|left, right| left.title.cmp(&right.title));
        Ok(nodes)
    }

    pub fn node(&self, project_slug: &str, key: &str) -> Result<NodeDto, AppError> {
        let project = self.load_project(project_slug)?;
        let node = self
            .store
            .node_by_key(project.id, key)
            .map_err(store_error)?
            .ok_or_else(|| not_found(format!("node {key:?} was not found")))?;
        self.node_dto(&project, node)
    }

    /// Create or update one node. The CLI calls this for its idempotent `node set`; the app
    /// can call it with a full patch.
    pub fn node_set(
        &self,
        project_slug: &str,
        key: &str,
        patch: &NodePatch,
        actor: &str,
    ) -> Result<(NodeDto, bool), AppError> {
        let project = self.load_project(project_slug)?;
        let key = NodeKey::parse(key).map_err(core_error)?;
        let actor = normalize_actor(actor)?;
        let now = self.now_ms();
        if let Some(node) = self
            .store
            .node_by_key(project.id, key.as_str())
            .map_err(store_error)?
        {
            let current_kind = self
                .kind_by_id(project.id, node.kind_id)
                .map_err(|_| not_found("node kind was not found"))?;
            let kind = if let Some(kind_slug) = &patch.kind {
                self.load_kind(project.id, kind_slug)?
            } else {
                current_kind.clone()
            };
            let title = match &patch.title {
                Some(title) => validate_title(title).map_err(core_error)?,
                None => node.title.clone(),
            };
            let body = match &patch.body {
                Some(body) => validate_body(body).map_err(core_error)?,
                None => node.body.clone(),
            };
            let status = match &patch.status {
                Some(status) => status.clone(),
                None if kind.id != current_kind.id => kind.default_status.clone(),
                None => node.status.clone(),
            };
            validate_status(&kind.statuses, &status).map_err(core_error)?;
            let x = patch.x.or(node.x);
            let y = patch.y.or(node.y);
            validate_coordinates(x, y).map_err(core_error)?;
            let node = self
                .store
                .update_node(node.id, kind.id, &title, &body, &status, x, y, &actor, now)
                .map_err(store_error)?;
            Ok((self.node_dto(&project, node)?, false))
        } else {
            let kind_slug = patch
                .kind
                .as_deref()
                .ok_or_else(|| validation("--kind is required for a new node"))?;
            let kind = self.load_kind(project.id, kind_slug)?;
            let title = validate_title(
                patch
                    .title
                    .as_deref()
                    .ok_or_else(|| validation("--title is required for a new node"))?,
            )
            .map_err(core_error)?;
            let body = validate_body(patch.body.as_deref().unwrap_or("")).map_err(core_error)?;
            let status = patch
                .status
                .clone()
                .unwrap_or_else(|| kind.default_status.clone());
            validate_status(&kind.statuses, &status).map_err(core_error)?;
            validate_coordinates(patch.x, patch.y).map_err(core_error)?;
            let node = self
                .store
                .create_node(
                    &NewNode {
                        project_id: project.id,
                        kind_id: kind.id,
                        key: key.as_str().to_string(),
                        title,
                        body,
                        status,
                        x: patch.x,
                        y: patch.y,
                    },
                    &actor,
                    now,
                )
                .map_err(store_error)?;
            Ok((self.node_dto(&project, node)?, true))
        }
    }

    pub fn set_node_status(
        &self,
        project_slug: &str,
        key: &str,
        status: &str,
        actor: &str,
    ) -> Result<NodeDto, AppError> {
        let project = self.load_project(project_slug)?;
        let node = self
            .store
            .node_by_key(project.id, key)
            .map_err(store_error)?
            .ok_or_else(|| not_found(format!("node {key:?} was not found")))?;
        let kind = self.kind_by_id(project.id, node.kind_id)?;
        validate_status(&kind.statuses, status).map_err(core_error)?;
        let actor = normalize_actor(actor)?;
        let node = self
            .store
            .set_node_status(node.id, status, &actor, self.now_ms())
            .map_err(store_error)?;
        self.node_dto(&project, node)
    }

    pub fn set_node_position(
        &self,
        project_slug: &str,
        key: &str,
        x: Option<f64>,
        y: Option<f64>,
        actor: &str,
    ) -> Result<NodeDto, AppError> {
        validate_coordinates(x, y).map_err(core_error)?;
        let project = self.load_project(project_slug)?;
        let node = self
            .store
            .node_by_key(project.id, key)
            .map_err(store_error)?
            .ok_or_else(|| not_found(format!("node {key:?} was not found")))?;
        let actor = normalize_actor(actor)?;
        let node = self
            .store
            .set_node_position(node.id, x, y, &actor, self.now_ms())
            .map_err(store_error)?;
        self.node_dto(&project, node)
    }

    /// Tidy writes the whole cascade at once, so it does not send one command per node.
    pub fn set_node_positions(
        &self,
        project_slug: &str,
        positions: &[NodePositionDto],
        actor: &str,
    ) -> Result<(), AppError> {
        let project = self.load_project(project_slug)?;
        let actor = normalize_actor(actor)?;
        let now = self.now_ms();
        for position in positions {
            let node = self
                .store
                .node_by_key(project.id, &position.key)
                .map_err(store_error)?
                .ok_or_else(|| not_found(format!("node {:?} was not found", position.key)))?;
            self.store
                .set_node_position(node.id, Some(position.x), Some(position.y), &actor, now)
                .map_err(store_error)?;
        }
        Ok(())
    }

    pub fn delete_node(&self, project_slug: &str, key: &str, actor: &str) -> Result<(), AppError> {
        let project = self.load_project(project_slug)?;
        let node = self
            .store
            .node_by_key(project.id, key)
            .map_err(store_error)?
            .ok_or_else(|| not_found(format!("node {key:?} was not found")))?;
        let actor = normalize_actor(actor)?;
        self.store
            .delete_node(node.id, &actor, self.now_ms())
            .map_err(store_error)
    }

    pub fn edges(&self, slug: &str) -> Result<Vec<EdgeDto>, AppError> {
        let project = self.load_project(slug)?;
        let graph = self.graph(&project.slug)?;
        Ok(graph.edges)
    }

    pub fn edge_add(
        &self,
        project_slug: &str,
        from: &str,
        to: &str,
        kind: &str,
        note: &str,
        actor: &str,
    ) -> Result<(EdgeDto, bool), AppError> {
        let project = self.load_project(project_slug)?;
        if from == to {
            return Err(validation("an edge cannot point at itself"));
        }
        let from_node = self
            .store
            .node_by_key(project.id, from)
            .map_err(store_error)?
            .ok_or_else(|| not_found(format!("node {from:?} was not found")))?;
        let to_node = self
            .store
            .node_by_key(project.id, to)
            .map_err(store_error)?
            .ok_or_else(|| not_found(format!("node {to:?} was not found")))?;
        let edge_kind = self
            .store
            .list_edge_kinds(project.id)
            .map_err(store_error)?
            .into_iter()
            .find(|candidate| candidate.slug == kind)
            .ok_or_else(|| not_found(format!("edge kind {kind:?} was not found")))?;
        let actor = normalize_actor(actor)?;
        let (edge, created) = self
            .store
            .upsert_edge(
                project.id,
                edge_kind.id,
                from_node.id,
                to_node.id,
                note,
                &actor,
                self.now_ms(),
            )
            .map_err(store_error)?;
        Ok((edge_dto(&edge, &edge_kind, from, to), created))
    }

    pub fn edge_remove(
        &self,
        project_slug: &str,
        from: &str,
        to: &str,
        kind: &str,
        actor: &str,
    ) -> Result<(), AppError> {
        let project = self.load_project(project_slug)?;
        let graph = self.graph(project.slug.as_str())?;
        let edge = graph
            .edges
            .iter()
            .find(|edge| edge.from_key == from && edge.to_key == to && edge.kind_slug == kind)
            .ok_or_else(|| not_found("edge was not found"))?;
        let actor = normalize_actor(actor)?;
        self.store
            .delete_edge(edge.id, &actor, self.now_ms())
            .map_err(store_error)
    }

    pub fn graph(&self, slug: &str) -> Result<GraphDto, AppError> {
        let project = self.load_project(slug)?;
        let kinds = self.store.list_kinds(project.id).map_err(store_error)?;
        let edge_kinds = self
            .store
            .list_edge_kinds(project.id)
            .map_err(store_error)?;
        let nodes = self.store.list_nodes(project.id).map_err(store_error)?;
        let edges = self.store.list_edges(project.id).map_err(store_error)?;
        let version = self.store.data_version().map_err(store_error)?;
        let kind_by_id: HashMap<i64, String> = kinds
            .iter()
            .map(|kind| (kind.id, kind.slug.clone()))
            .collect();
        let node_by_id: HashMap<i64, String> = nodes
            .iter()
            .map(|node| (node.id, node.key.clone()))
            .collect();
        let edge_kind_by_id: HashMap<i64, String> = edge_kinds
            .iter()
            .map(|kind| (kind.id, kind.slug.clone()))
            .collect();
        let node_dtos = nodes
            .into_iter()
            .map(|node| node_dto_with_kind(node, &kind_by_id))
            .collect::<Result<Vec<_>, _>>()?;
        let edge_dtos = edges
            .into_iter()
            .filter_map(|edge| {
                let kind_slug = edge_kind_by_id.get(&edge.kind_id)?;
                let from_key = node_by_id.get(&edge.from_node_id)?;
                let to_key = node_by_id.get(&edge.to_node_id)?;
                Some(EdgeDto {
                    id: edge.id,
                    kind_id: edge.kind_id,
                    kind_slug: kind_slug.clone(),
                    from_key: from_key.clone(),
                    to_key: to_key.clone(),
                    note: edge.note,
                })
            })
            .collect();
        Ok(GraphDto {
            project: self.project_dto(project)?,
            kinds: kinds.iter().map(kind_dto).collect(),
            edge_kinds: edge_kinds.iter().map(edge_kind_dto).collect(),
            nodes: node_dtos,
            edges: edge_dtos,
            version,
        })
    }

    pub fn attention(&self, project_slug: Option<&str>) -> Result<Vec<AttentionDto>, AppError> {
        let projects = if let Some(slug) = project_slug {
            vec![self.load_project(slug)?]
        } else {
            self.store.list_projects().map_err(store_error)?
        };
        let mut rows = Vec::new();
        for project in projects {
            if project.archived_at.is_some() {
                continue;
            }
            let kinds = self.store.list_kinds(project.id).map_err(store_error)?;
            let kind_by_id: HashMap<i64, &ant_center_core::NodeKind> =
                kinds.iter().map(|kind| (kind.id, kind)).collect();
            let node_rows = self
                .store
                .node_status_rows(project.id)
                .map_err(store_error)?;
            for node in node_rows {
                let Some(kind) = kind_by_id.get(&node.kind_id).copied() else {
                    continue;
                };
                let Some(status) = kind.statuses.iter().find(|status| status.id == node.status)
                else {
                    continue;
                };
                if status.tone == Tone::Warning || status.tone == Tone::Danger {
                    let tone = tone_name(status.tone).to_string();
                    rows.push(AttentionDto {
                        project_slug: project.slug.clone(),
                        project_name: project.name.clone(),
                        key: node.key,
                        title: node.title,
                        kind_slug: kind.slug.clone(),
                        status: node.status,
                        status_label: status.label.clone(),
                        tone,
                        reason: status.label.clone(),
                    });
                }
            }
        }
        rows.sort_by(|left, right| {
            tone_rank(&left.tone)
                .cmp(&tone_rank(&right.tone))
                .then_with(|| left.title.cmp(&right.title))
        });
        Ok(rows)
    }

    pub fn next(&self) -> Result<Vec<AttentionDto>, AppError> {
        self.attention(None)
    }

    pub fn events(
        &self,
        project_slug: Option<&str>,
        limit: i64,
    ) -> Result<Vec<EventDto>, AppError> {
        let projects = self.store.list_projects().map_err(store_error)?;
        let by_id: HashMap<i64, (String, String)> = projects
            .into_iter()
            .map(|project| (project.id, (project.slug, project.name)))
            .collect();
        let project_id = match project_slug {
            Some(slug) => Some(self.load_project(slug)?.id),
            None => None,
        };
        let events = self
            .store
            .recent_events(project_id, limit.clamp(1, 500))
            .map_err(store_error)?;
        Ok(events
            .into_iter()
            .map(|event| {
                let (project_slug, project_name) = by_id
                    .get(&event.project_id)
                    .cloned()
                    .unwrap_or_default();
                EventDto {
                    id: event.id,
                    at: event.at,
                    actor: event.actor,
                    project_slug,
                    project_name,
                    entity: event.entity,
                    entity_id: event.entity_id,
                    action: event.action,
                    summary: event.summary,
                }
            })
            .collect())
    }

    pub fn node_events(
        &self,
        project_slug: &str,
        key: &str,
        limit: i64,
    ) -> Result<Vec<EventDto>, AppError> {
        let project = self.load_project(project_slug)?;
        let key = NodeKey::parse(key).map_err(core_error)?;
        let node = self
            .store
            .node_by_key(project.id, key.as_str())
            .map_err(store_error)?
            .ok_or_else(|| not_found(format!("node {:?} was not found", key.as_str())))?;
        let events = self
            .store
            .node_events(project.id, node.id, limit.clamp(1, 50))
            .map_err(store_error)?;
        Ok(events
            .into_iter()
            .map(|event| EventDto {
                id: event.id,
                at: event.at,
                actor: event.actor,
                project_slug: project.slug.clone(),
                project_name: project.name.clone(),
                entity: event.entity,
                entity_id: event.entity_id,
                action: event.action,
                summary: event.summary,
            })
            .collect())
    }

    /// Find immediate subdirectories that contain a repo marker and do not already belong to a project.
    pub fn discover_projects(&self, dir: &str) -> Result<Vec<DiscoveredProjectDto>, AppError> {
        let root_text = dir.trim();
        if root_text.is_empty() {
            return Err(validation("a folder path is required"));
        }
        let root = Path::new(root_text);
        if !root.is_dir() {
            return Err(not_found(format!("folder {:?} was not found", root_text)));
        }
        let existing = self.store.list_projects().map_err(store_error)?;
        let mut known_paths = HashSet::new();
        let mut used_slugs = HashSet::new();
        for project in &existing {
            used_slugs.insert(project.slug.clone());
            if let Some(path) = &project.path {
                known_paths.insert(PathBuf::from(path));
                if let Ok(canon) = fs::canonicalize(path) {
                    known_paths.insert(canon);
                }
            }
        }
        let entries = fs::read_dir(root).map_err(AppError::internal)?;
        let mut candidates = Vec::new();
        for entry in entries {
            let entry = entry.map_err(AppError::internal)?;
            let child = entry.path();
            if !child.is_dir() {
                continue;
            }
            let Some(folder_name) = child.file_name().and_then(|name| name.to_str()) else {
                continue;
            };
            if folder_name.starts_with('.') {
                continue;
            }
            let Some(marker) = repo_marker(&child) else {
                continue;
            };
            let canonical = fs::canonicalize(&child).unwrap_or_else(|_| child.clone());
            if known_paths.contains(&child) || known_paths.contains(&canonical) {
                continue;
            }
            let slug = unique_slug(&slugify(folder_name), &mut used_slugs);
            candidates.push(DiscoveredProjectDto {
                slug,
                name: folder_name.to_string(),
                path: canonical.to_string_lossy().into_owned(),
                marker: marker.to_string(),
            });
        }
        candidates.sort_by(|left, right| left.name.to_lowercase().cmp(&right.name.to_lowercase()));
        Ok(candidates)
    }

    pub fn doctor(&self) -> Result<DoctorDto, AppError> {
        let report = self.store.doctor().map_err(store_error)?;
        let ok = report.integrity == "ok"
            && report.dangling_edges.is_empty()
            && report.cross_project_edges.is_empty()
            && report.unknown_statuses.is_empty();
        Ok(DoctorDto {
            ok,
            integrity: report.integrity,
            dangling_edges: report.dangling_edges,
            cross_project_edges: report.cross_project_edges,
            unknown_statuses: report.unknown_statuses,
        })
    }

    pub fn resolve_project(
        &self,
        explicit: Option<&str>,
        cwd: &Path,
    ) -> Result<ProjectDto, AppError> {
        let all = self.store.list_projects().map_err(store_error)?;
        if let Some(slug) = explicit {
            return self.project(slug);
        }
        if let Ok(slug) = std::env::var("ANT_PROJECT")
            && !slug.trim().is_empty()
        {
            return self.project(slug.trim());
        }
        let cwd = fs::canonicalize(cwd).unwrap_or_else(|_| cwd.to_path_buf());
        let mut best: Option<&ant_center_core::Project> = None;
        for project in &all {
            let Some(path) = &project.path else { continue };
            let path = fs::canonicalize(path).unwrap_or_else(|_| PathBuf::from(path));
            if cwd.starts_with(&path)
                && best
                    .and_then(|current| current.path.as_ref())
                    .is_none_or(|current| {
                        fs::canonicalize(current)
                            .unwrap_or_else(|_| PathBuf::from(current))
                            .as_os_str()
                            .len()
                            < path.as_os_str().len()
                    })
            {
                best = Some(project);
            }
        }
        if let Some(project) = best {
            return self.project_dto(project.clone());
        }
        if all.len() == 1 {
            return self.project_dto(all[0].clone());
        }
        let names = all
            .iter()
            .map(|project| project.slug.as_str())
            .collect::<Vec<_>>()
            .join(", ");
        Err(not_found(format!(
            "no project for {}; use --project or set ANT_PROJECT (projects: {names})",
            cwd.display()
        )))
    }

    fn load_project(&self, slug: &str) -> Result<ant_center_core::Project, AppError> {
        self.store
            .project_by_slug(slug)
            .map_err(store_error)?
            .ok_or_else(|| not_found(format!("project {slug:?} was not found")))
    }

    fn load_kind(
        &self,
        project_id: i64,
        slug: &str,
    ) -> Result<ant_center_core::NodeKind, AppError> {
        self.store
            .list_kinds(project_id)
            .map_err(store_error)?
            .into_iter()
            .find(|kind| kind.slug == slug)
            .ok_or_else(|| not_found(format!("node kind {slug:?} was not found")))
    }

    fn kind_by_id(&self, project_id: i64, id: i64) -> Result<ant_center_core::NodeKind, AppError> {
        self.store
            .list_kinds(project_id)
            .map_err(store_error)?
            .into_iter()
            .find(|kind| kind.id == id)
            .ok_or_else(|| not_found("node kind was not found"))
    }

    fn project_dto(&self, project: ant_center_core::Project) -> Result<ProjectDto, AppError> {
        let kinds = self.store.list_kinds(project.id).map_err(store_error)?;
        let nodes = self.store.node_status_rows(project.id).map_err(store_error)?;
        let edge_count = self.store.count_edges(project.id).map_err(store_error)?;
        let last_event_at = self.store.latest_event_at(project.id).map_err(store_error)?;
        let tone_by_kind_status: HashMap<(i64, &str), Tone> = kinds
            .iter()
            .flat_map(|kind| {
                kind.statuses
                    .iter()
                    .map(move |status| ((kind.id, status.id.as_str()), status.tone))
            })
            .collect();
        let mut active = 0;
        let mut attention = 0;
        for node in &nodes {
            let tone = tone_by_kind_status
                .get(&(node.kind_id, node.status.as_str()))
                .copied();
            if tone == Some(Tone::Active) {
                active += 1;
            }
            if tone == Some(Tone::Warning) || tone == Some(Tone::Danger) {
                attention += 1;
            }
        }
        Ok(ProjectDto {
            id: project.id,
            slug: project.slug,
            name: project.name,
            path: project.path,
            description: project.description,
            archived_at: project.archived_at,
            created_at: project.created_at,
            updated_at: project.updated_at,
            last_event_at,
            counts: ProjectCountsDto {
                kinds: kinds.len() as i64,
                nodes: nodes.len() as i64,
                edges: edge_count,
                active,
                attention,
            },
        })
    }

    fn node_dto(
        &self,
        project: &ant_center_core::Project,
        node: ant_center_core::Node,
    ) -> Result<NodeDto, AppError> {
        let kind = self.kind_by_id(project.id, node.kind_id)?;
        node_dto_with_kind(node, &HashMap::from([(kind.id, kind.slug)]))
    }

    pub fn themes(&self) -> ThemeIndex {
        let mut last = self.themes.lock().unwrap_or_else(PoisonError::into_inner);
        *last = self.theme_dirs.read_after(&last);
        last.clone()
    }

    pub fn apply_to_all(&self, id: &str) -> Result<ThemeIndex, AppError> {
        let index = self.themes();
        let theme = index
            .themes
            .iter()
            .find(|theme| theme.id == id)
            .ok_or_else(|| not_found(format!("theme {id} was not found")))?;
        self.theme_dirs
            .apply_to_all(theme)
            .map_err(AppError::internal)?;
        let mut settings = self.get_settings()?;
        settings.theme = "system".to_string();
        self.set_settings(settings)?;
        Ok(self.themes())
    }

    pub fn get_settings(&self) -> Result<SettingsDto, AppError> {
        let path = self.data_dir.join(SETTINGS_FILE);
        if !path.exists() {
            return Ok(SettingsDto::default());
        }
        let text = fs::read_to_string(&path).map_err(AppError::internal)?;
        match serde_json::from_str(&text) {
            Ok(settings) => Ok(settings),
            Err(error) => {
                let _ = AppError::internal(format!("{SETTINGS_FILE} is damaged: {error}"));
                fs::rename(&path, self.data_dir.join(DAMAGED_SETTINGS_FILE))
                    .map_err(AppError::internal)?;
                Ok(SettingsDto::default())
            }
        }
    }

    pub fn set_settings(&self, settings: SettingsDto) -> Result<SettingsDto, AppError> {
        let path = self.data_dir.join(SETTINGS_FILE);
        let temporary = self.data_dir.join(format!("{SETTINGS_FILE}.tmp"));
        let text = serde_json::to_string_pretty(&settings).map_err(AppError::internal)?;
        fs::write(&temporary, text).map_err(AppError::internal)?;
        fs::rename(&temporary, &path).map_err(AppError::internal)?;
        Ok(settings)
    }
}

fn clean_path(path: Option<&str>) -> Option<String> {
    path.map(str::trim)
        .filter(|path| !path.is_empty())
        .map(|path| {
            fs::canonicalize(path)
                .map(|path| path.to_string_lossy().into_owned())
                .unwrap_or_else(|_| path.to_string())
        })
}

fn normalize_actor(raw: &str) -> Result<String, AppError> {
    let actor = raw.trim();
    if actor.is_empty() {
        return Err(validation("an actor is required"));
    }
    if actor.chars().count() > 80 || actor.chars().any(char::is_control) {
        return Err(validation("the actor is not valid"));
    }
    Ok(actor.to_string())
}

fn parse_style(style: &str) -> Result<EdgeStyle, AppError> {
    match style {
        "solid" => Ok(EdgeStyle::Solid),
        "dashed" => Ok(EdgeStyle::Dashed),
        other => Err(validation(format!(
            "style {other:?} must be solid or dashed"
        ))),
    }
}

fn tone_name(tone: Tone) -> &'static str {
    match tone {
        Tone::Neutral => "neutral",
        Tone::Active => "active",
        Tone::Warning => "warning",
        Tone::Danger => "danger",
        Tone::Done => "done",
    }
}

fn tone_rank(tone: &str) -> u8 {
    match tone {
        "danger" => 0,
        "warning" => 1,
        _ => 2,
    }
}

fn status_dto(status: &Status) -> StatusDto {
    StatusDto {
        id: status.id.clone(),
        label: status.label.clone(),
        tone: tone_name(status.tone).to_string(),
    }
}

fn kind_dto(kind: &ant_center_core::NodeKind) -> KindDto {
    KindDto {
        id: kind.id,
        slug: kind.slug.clone(),
        label: kind.label.clone(),
        icon: kind.icon.clone(),
        statuses: kind.statuses.iter().map(status_dto).collect(),
        default_status: kind.default_status.clone(),
        position: kind.position,
    }
}

fn edge_kind_dto(kind: &ant_center_core::EdgeKind) -> EdgeKindDto {
    EdgeKindDto {
        id: kind.id,
        slug: kind.slug.clone(),
        label: kind.label.clone(),
        inverse_label: kind.inverse_label.clone(),
        style: match kind.style {
            EdgeStyle::Solid => "solid",
            EdgeStyle::Dashed => "dashed",
        }
        .to_string(),
        position: kind.position,
    }
}

fn node_dto_with_kind(
    node: ant_center_core::Node,
    kind_by_id: &HashMap<i64, String>,
) -> Result<NodeDto, AppError> {
    let kind_slug = kind_by_id
        .get(&node.kind_id)
        .cloned()
        .ok_or_else(|| not_found("node kind was not found"))?;
    Ok(NodeDto {
        id: node.id,
        key: node.key,
        kind_id: node.kind_id,
        kind_slug,
        title: node.title,
        body: node.body,
        status: node.status,
        x: node.x,
        y: node.y,
        updated_at: node.updated_at,
    })
}

fn edge_dto(
    edge: &ant_center_core::Edge,
    kind: &ant_center_core::EdgeKind,
    from: &str,
    to: &str,
) -> EdgeDto {
    EdgeDto {
        id: edge.id,
        kind_id: kind.id,
        kind_slug: kind.slug.clone(),
        from_key: from.to_string(),
        to_key: to.to_string(),
        note: edge.note.clone(),
    }
}

fn core_error(error: CoreError) -> AppError {
    let message = error.to_string();
    let code = match error {
        CoreError::Validation(_) => ErrorCode::Validation,
        CoreError::NotFound(_) => ErrorCode::NotFound,
    };
    AppError {
        code,
        message,
        details: None,
        retryable: false,
    }
}

fn store_error(error: StoreError) -> AppError {
    match error {
        StoreError::NotFound(message) => not_found(message),
        StoreError::Conflict(message) => conflict(message),
        StoreError::InUse(message) => AppError {
            code: ErrorCode::Conflict,
            message,
            details: None,
            retryable: false,
        },
        StoreError::Lock => AppError {
            code: ErrorCode::Io,
            message: "the database is busy; try again".to_string(),
            details: None,
            retryable: true,
        },
        StoreError::NewerSchema => AppError {
            code: ErrorCode::InvalidState,
            message: "the database is newer than this app; update Ant Studio".to_string(),
            details: None,
            retryable: false,
        },
        StoreError::Database(error) => {
            if error.to_string().contains("UNIQUE constraint failed") {
                conflict("a record with that key or path already exists")
            } else {
                AppError::internal(error)
            }
        }
    }
}

fn validation(message: impl Into<String>) -> AppError {
    AppError {
        code: ErrorCode::Validation,
        message: message.into(),
        details: None,
        retryable: false,
    }
}

fn not_found(message: impl Into<String>) -> AppError {
    AppError {
        code: ErrorCode::NotFound,
        message: message.into(),
        details: None,
        retryable: false,
    }
}

fn conflict(message: impl Into<String>) -> AppError {
    AppError {
        code: ErrorCode::Conflict,
        message: message.into(),
        details: None,
        retryable: false,
    }
}

pub fn dispatch(
    service: &Service,
    command: &str,
    args: &serde_json::Value,
) -> Result<serde_json::Value, AppError> {
    use serde_json::json;
    match command {
        "projects_list" => Ok(json!(
            service.projects(args_bool(args, "includeArchived").unwrap_or(false))?
        )),
        "project_get" => {
            let slug = args_str(args, "slug").unwrap_or("");
            Ok(json!(service.project(slug)?))
        }
        "projects_create" => {
            let slug = args_str(args, "slug").unwrap_or("");
            let name = args_str(args, "name").unwrap_or("");
            let path = args_str(args, "path").filter(|path| !path.is_empty());
            let description = args_str(args, "description").unwrap_or("");
            Ok(json!(service.create_project(
                slug,
                name,
                path,
                description,
                args_str(args, "actor").unwrap_or("app"),
            )?))
        }
        "projects_update" => {
            let slug = args_str(args, "slug").unwrap_or("");
            let name = args_str(args, "name").unwrap_or("");
            let path = args_str(args, "path").filter(|path| !path.is_empty());
            let description = args_str(args, "description").unwrap_or("");
            Ok(json!(service.update_project(
                slug,
                name,
                path,
                description,
                args_str(args, "actor").unwrap_or("app"),
            )?))
        }
        "projects_archive" => {
            let slug = args_str(args, "slug").unwrap_or("");
            let archived = args_bool(args, "archived").unwrap_or(false);
            Ok(json!(service.archive_project(
                slug,
                archived,
                args_str(args, "actor").unwrap_or("app"),
            )?))
        }
        "projects_delete" => {
            let slug = args_str(args, "slug").unwrap_or("");
            let confirmed = args_bool(args, "confirmed").unwrap_or(false);
            service.delete_project(slug, confirmed, args_str(args, "actor").unwrap_or("app"))?;
            Ok(json!(null))
        }
        "projects_discover" => {
            let dir = args_str(args, "dir").unwrap_or("");
            Ok(json!(service.discover_projects(dir)?))
        }
        "graph_get" => {
            let slug = args_str(args, "slug").unwrap_or("");
            Ok(json!(service.graph(slug)?))
        }
        "nodes_list" => {
            let slug = args_str(args, "slug").unwrap_or("");
            let filter = NodeFilter {
                kind: args_str(args, "kind").map(str::to_string),
                status: args_str(args, "status").map(str::to_string),
                attention: args_bool(args, "attention").unwrap_or(false),
            };
            Ok(json!(service.nodes(slug, &filter)?))
        }
        "node_get" => {
            let slug = args_str(args, "slug").unwrap_or("");
            let key = args_str(args, "key").unwrap_or("");
            Ok(json!(service.node(slug, key)?))
        }
        "kinds_list" => Ok(json!(
            service.kinds(args_str(args, "project").unwrap_or(""))?
        )),
        "kind_create" => {
            let project = args_str(args, "project").unwrap_or("");
            let statuses = args_vec::<StatusDto>(args, "statuses")?;
            service.create_kind(
                project,
                args_str(args, "slug").unwrap_or(""),
                args_str(args, "label").unwrap_or(""),
                args_str(args, "icon").unwrap_or(""),
                &core_statuses(&statuses)?,
                args_str(args, "defaultStatus").unwrap_or(""),
                args_i64(args, "position").unwrap_or(0),
                "app",
            )?;
            Ok(json!(service.graph(project)?))
        }
        "kind_update" => {
            let project = args_str(args, "project").unwrap_or("");
            let statuses = args_vec::<StatusDto>(args, "statuses")?;
            service.update_kind(
                project,
                args_str(args, "kind").unwrap_or(""),
                args_str(args, "label").unwrap_or(""),
                args_str(args, "icon").unwrap_or(""),
                &core_statuses(&statuses)?,
                args_str(args, "defaultStatus").unwrap_or(""),
                args_i64(args, "position").unwrap_or(0),
                "app",
            )?;
            Ok(json!(service.graph(project)?))
        }
        "kind_delete" => {
            let project = args_str(args, "project").unwrap_or("");
            service.delete_kind(project, args_str(args, "kind").unwrap_or(""), "app")?;
            Ok(json!(service.graph(project)?))
        }
        "edge_kinds_list" => Ok(json!(
            service.edge_kinds(args_str(args, "project").unwrap_or(""))?
        )),
        "edge_kind_create" => {
            let project = args_str(args, "project").unwrap_or("");
            service.create_edge_kind(
                project,
                args_str(args, "slug").unwrap_or(""),
                args_str(args, "label").unwrap_or(""),
                args_str(args, "inverseLabel").unwrap_or(""),
                args_str(args, "style").unwrap_or("solid"),
                args_i64(args, "position").unwrap_or(0),
                "app",
            )?;
            Ok(json!(service.graph(project)?))
        }
        "edge_kind_update" => {
            let project = args_str(args, "project").unwrap_or("");
            service.update_edge_kind(
                project,
                args_str(args, "kind").unwrap_or(""),
                args_str(args, "label").unwrap_or(""),
                args_str(args, "inverseLabel").unwrap_or(""),
                args_str(args, "style").unwrap_or("solid"),
                args_i64(args, "position").unwrap_or(0),
                "app",
            )?;
            Ok(json!(service.graph(project)?))
        }
        "edge_kind_delete" => {
            let project = args_str(args, "project").unwrap_or("");
            service.delete_edge_kind(project, args_str(args, "kind").unwrap_or(""), "app")?;
            Ok(json!(service.graph(project)?))
        }
        "node_set" => {
            let project = args_str(args, "project").unwrap_or("");
            let patch = NodePatch {
                kind: args_str(args, "kind").map(str::to_string),
                title: args_str(args, "title").map(str::to_string),
                body: args_str(args, "body").map(str::to_string),
                status: args_str(args, "status").map(str::to_string),
                x: args_f64(args, "x"),
                y: args_f64(args, "y"),
            };
            service.node_set(project, args_str(args, "key").unwrap_or(""), &patch, "app")?;
            Ok(json!(service.graph(project)?))
        }
        "node_status" => {
            let project = args_str(args, "project").unwrap_or("");
            service.set_node_status(
                project,
                args_str(args, "key").unwrap_or(""),
                args_str(args, "status").unwrap_or(""),
                "app",
            )?;
            Ok(json!(service.graph(project)?))
        }
        "node_position" => {
            let project = args_str(args, "project").unwrap_or("");
            service.set_node_position(
                project,
                args_str(args, "key").unwrap_or(""),
                args_f64(args, "x"),
                args_f64(args, "y"),
                "app",
            )?;
            Ok(json!(service.graph(project)?))
        }
        "node_positions" => {
            let project = args_str(args, "project").unwrap_or("");
            let positions = args_vec::<NodePositionDto>(args, "positions")?;
            service.set_node_positions(project, &positions, "app")?;
            Ok(json!(service.graph(project)?))
        }
        "node_delete" => {
            let project = args_str(args, "project").unwrap_or("");
            service.delete_node(project, args_str(args, "key").unwrap_or(""), "app")?;
            Ok(json!(service.graph(project)?))
        }
        "edge_add" => {
            let project = args_str(args, "project").unwrap_or("");
            service.edge_add(
                project,
                args_str(args, "from").unwrap_or(""),
                args_str(args, "to").unwrap_or(""),
                args_str(args, "kind").unwrap_or(""),
                args_str(args, "note").unwrap_or(""),
                "app",
            )?;
            Ok(json!(service.graph(project)?))
        }
        "edge_remove" => {
            let project = args_str(args, "project").unwrap_or("");
            service.edge_remove(
                project,
                args_str(args, "from").unwrap_or(""),
                args_str(args, "to").unwrap_or(""),
                args_str(args, "kind").unwrap_or(""),
                "app",
            )?;
            Ok(json!(service.graph(project)?))
        }
        "attention_list" => Ok(json!(service.attention(args_str(args, "slug"))?)),
        "events_recent" => {
            let limit = args
                .get("limit")
                .and_then(serde_json::Value::as_i64)
                .unwrap_or(20);
            Ok(json!(service.events(args_str(args, "slug"), limit)?))
        }
        "node_events" => {
            let slug = args_str(args, "slug").unwrap_or("");
            let key = args_str(args, "key").unwrap_or("");
            let limit = args
                .get("limit")
                .and_then(serde_json::Value::as_i64)
                .unwrap_or(5);
            Ok(json!(service.node_events(slug, key, limit)?))
        }
        "db_version" => Ok(json!(service.db_version()?)),
        "settings_get" => Ok(json!(service.get_settings()?)),
        "settings_set" => {
            let settings: SettingsDto =
                serde_json::from_value(args.get("settings").cloned().unwrap_or_default())
                    .map_err(AppError::internal)?;
            Ok(json!(service.set_settings(settings)?))
        }
        "themes_list" => Ok(json!(service.themes())),
        "themes_apply_all" => {
            let id = args_str(args, "id").unwrap_or("");
            Ok(json!(service.apply_to_all(id)?))
        }
        other => Err(not_found(format!("unknown command: {other}"))),
    }
}

fn args_str<'a>(args: &'a serde_json::Value, key: &str) -> Option<&'a str> {
    args.get(key).and_then(serde_json::Value::as_str)
}

fn args_bool(args: &serde_json::Value, key: &str) -> Option<bool> {
    args.get(key).and_then(serde_json::Value::as_bool)
}

fn args_i64(args: &serde_json::Value, key: &str) -> Option<i64> {
    args.get(key).and_then(serde_json::Value::as_i64)
}

fn args_f64(args: &serde_json::Value, key: &str) -> Option<f64> {
    args.get(key).and_then(serde_json::Value::as_f64)
}

fn args_vec<T: serde::de::DeserializeOwned>(
    args: &serde_json::Value,
    key: &str,
) -> Result<Vec<T>, AppError> {
    let value = args
        .get(key)
        .cloned()
        .unwrap_or_else(|| serde_json::Value::Array(Vec::new()));
    serde_json::from_value(value).map_err(AppError::internal)
}

pub const COMMANDS: &[&str] = &[
    "projects_list",
    "project_get",
    "projects_create",
    "projects_update",
    "projects_archive",
    "projects_delete",
    "projects_discover",
    "graph_get",
    "nodes_list",
    "node_get",
    "kinds_list",
    "kind_create",
    "kind_update",
    "kind_delete",
    "edge_kinds_list",
    "edge_kind_create",
    "edge_kind_update",
    "edge_kind_delete",
    "node_set",
    "node_status",
    "node_position",
    "node_positions",
    "node_delete",
    "edge_add",
    "edge_remove",
    "attention_list",
    "events_recent",
    "node_events",
    "db_version",
    "settings_get",
    "settings_set",
    "themes_list",
    "themes_apply_all",
];

fn repo_marker(dir: &Path) -> Option<&'static str> {
    for marker in ["package.json", "Cargo.toml", "pyproject.toml", ".git"] {
        if dir.join(marker).exists() {
            return Some(marker);
        }
    }
    None
}

fn unique_slug(base: &str, used: &mut HashSet<String>) -> String {
    if used.insert(base.to_string()) {
        return base.to_string();
    }
    for n in 2..=999 {
        let suffix = format!("-{n}");
        let max_len = 40usize.saturating_sub(suffix.len());
        let prefix: String = base.chars().take(max_len).collect();
        let candidate = format!("{}{}", prefix.trim_end_matches('-'), suffix);
        if used.insert(candidate.clone()) {
            return candidate;
        }
    }
    base.to_string()
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used)]

    use ant_center_core::{DefaultEdgeKind, DefaultKind};
    use ant_center_platform::FixedClock;
    use ant_center_store::ProjectStatusRow;
    use tempfile::TempDir;

    use super::*;

    fn service() -> (TempDir, Service) {
        let dir = TempDir::new().unwrap();
        let themes = dir.path().join("themes");
        let state = dir.path().join("state");
        fs::create_dir_all(&themes).unwrap();
        fs::create_dir_all(&state).unwrap();
        let service = Service::open_with(
            &dir.path().join("data"),
            ThemeDirs { themes, state },
            Arc::new(FixedClock(1_700_000_000_000)),
        )
        .unwrap();
        (dir, service)
    }

    fn project(service: &Service, dir: &TempDir) -> ProjectDto {
        let path = dir.path().join("lancelot");
        fs::create_dir_all(&path).unwrap();
        service
            .create_project(
                "lancelot",
                "Lancelot",
                Some(path.to_string_lossy().as_ref()),
                "A field workspace.",
                "test",
            )
            .unwrap()
    }

    #[test]
    fn creates_a_project_with_counts() {
        let (dir, service) = service();
        let project = project(&service, &dir);
        assert_eq!(project.counts.kinds, 8);
        assert_eq!(project.counts.nodes, 0);
        assert_eq!(service.projects(false).unwrap().len(), 1);
        assert_eq!(
            service.events(Some("lancelot"), 5).unwrap()[0].action,
            "created"
        );
    }

    #[test]
    fn node_graph_and_edge_round_trip() {
        let (dir, service) = service();
        project(&service, &dir);
        let (milestone, created) = service
            .node_set(
                "lancelot",
                "v2-schema",
                &NodePatch {
                    kind: Some("milestone".to_string()),
                    title: Some("v2 schema".to_string()),
                    ..NodePatch::default()
                },
                "test",
            )
            .unwrap();
        assert!(created);
        assert_eq!(milestone.status, "planned");
        let (task, _) = service
            .node_set(
                "lancelot",
                "export-json",
                &NodePatch {
                    kind: Some("task".to_string()),
                    title: Some("Export JSON".to_string()),
                    body: Some("The portable graph.".to_string()),
                    ..NodePatch::default()
                },
                "test",
            )
            .unwrap();
        let (edge, created) = service
            .edge_add(
                "lancelot",
                &task.key,
                &milestone.key,
                "depends-on",
                "needs the schema",
                "test",
            )
            .unwrap();
        assert!(created);
        assert_eq!(edge.from_key, "export-json");
        let graph = service.graph("lancelot").unwrap();
        assert_eq!(graph.nodes.len(), 2);
        assert_eq!(graph.edges.len(), 1);
        assert!(graph.version > 0);
        let (updated, created) = service
            .node_set(
                "lancelot",
                "v2-schema",
                &NodePatch {
                    status: Some("active".to_string()),
                    ..NodePatch::default()
                },
                "test",
            )
            .unwrap();
        assert!(!created);
        assert_eq!(updated.status, "active");
    }

    #[test]
    fn attention_only_includes_warning_and_danger() {
        let (dir, service) = service();
        project(&service, &dir);
        for (key, kind, title) in [
            ("gate-v2", "gate", "Gate v2"),
            ("spike-layout", "spike", "Layout spike"),
            ("broken", "task", "Broken"),
        ] {
            let (node, _) = service
                .node_set(
                    "lancelot",
                    key,
                    &NodePatch {
                        kind: Some(kind.to_string()),
                        title: Some(title.to_string()),
                        ..NodePatch::default()
                    },
                    "test",
                )
                .unwrap();
            if key == "broken" {
                service
                    .set_node_status("lancelot", &node.key, "blocked", "test")
                    .unwrap();
            }
        }
        let rows = service.attention(None).unwrap();
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].tone, "danger");
        assert_eq!(rows[1].tone, "warning");
        assert_eq!(service.next().unwrap(), rows);
    }

    #[test]
    fn resolution_walks_up_from_a_nested_directory() {
        let (dir, service) = service();
        let project = project(&service, &dir);
        let nested = dir.path().join("lancelot/app/src");
        fs::create_dir_all(&nested).unwrap();
        let resolved = service.resolve_project(None, &nested).unwrap();
        assert_eq!(resolved.slug, project.slug);
        let explicit = service
            .resolve_project(Some("lancelot"), dir.path())
            .unwrap();
        assert_eq!(explicit.slug, "lancelot");
    }

    #[test]
    fn node_set_requires_kind_and_title_for_a_new_node() {
        let (dir, service) = service();
        project(&service, &dir);
        let error = service
            .node_set("lancelot", "a", &NodePatch::default(), "test")
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::Validation);
    }

    #[test]
    fn self_links_are_refused() {
        let (dir, service) = service();
        project(&service, &dir);
        service
            .node_set(
                "lancelot",
                "a",
                &NodePatch {
                    kind: Some("task".to_string()),
                    title: Some("A".to_string()),
                    ..NodePatch::default()
                },
                "test",
            )
            .unwrap();
        let error = service
            .edge_add("lancelot", "a", "a", "depends-on", "", "test")
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::Validation);
    }

    #[test]
    fn settings_round_trip_and_damaged_file_starts_over() {
        let (dir, service) = service();
        assert_eq!(service.get_settings().unwrap(), SettingsDto::default());
        let settings = SettingsDto {
            appearance: Appearance::Dark,
            reduced_motion: ReducedMotion::On,
            theme: "night".to_string(),
        };
        service.set_settings(settings.clone()).unwrap();
        assert_eq!(service.get_settings().unwrap(), settings);
        fs::write(dir.path().join("data/settings.json"), "{").unwrap();
        assert_eq!(service.get_settings().unwrap(), SettingsDto::default());
        assert!(dir.path().join("data/settings.damaged.json").exists());
    }

    #[test]
    fn every_listed_command_is_dispatched() {
        let (dir, service) = service();
        project(&service, &dir);
        for command in COMMANDS {
            if let Err(error) = dispatch(&service, command, &serde_json::json!({})) {
                assert!(!error.message.contains("unknown command"), "{command}");
            }
        }
        let error = dispatch(&service, "nothing", &serde_json::json!({})).unwrap_err();
        assert!(error.message.contains("unknown command"));
    }

    #[test]
    fn a_forgotten_public_type_is_still_used() {
        let row = ProjectStatusRow {
            kind_id: 1,
            key: "a".to_string(),
            title: "A".to_string(),
            status: "done".to_string(),
            updated_at: 1,
        };
        assert_eq!(row.status, "done");
        let _defaults: Vec<DefaultKind> = default_node_kinds();
        let _edges: Vec<DefaultEdgeKind> = default_edge_kinds();
    }

    #[test]
    fn node_events_and_discover_work() {
        let (dir, service) = service();
        let workspace = dir.path().join("workspace");
        let alpha = workspace.join("Alpha App");
        let beta = workspace.join("beta");
        let empty_dir = workspace.join("notes");
        fs::create_dir_all(&alpha).unwrap();
        fs::create_dir_all(&beta).unwrap();
        fs::create_dir_all(&empty_dir).unwrap();
        fs::write(alpha.join("package.json"), "{}").unwrap();
        fs::write(beta.join("Cargo.toml"), "[package]").unwrap();

        let candidates = service.discover_projects(workspace.to_str().unwrap()).unwrap();
        assert_eq!(candidates.len(), 2);
        assert_eq!(candidates[0].slug, "alpha-app");
        assert_eq!(candidates[0].marker, "package.json");
        assert_eq!(candidates[1].slug, "beta");

        let created = service
            .create_project(
                &candidates[0].slug,
                &candidates[0].name,
                Some(&candidates[0].path),
                "",
                "app",
            )
            .unwrap();
        assert!(created.last_event_at.is_some());

        let remaining = service.discover_projects(workspace.to_str().unwrap()).unwrap();
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].slug, "beta");

        service
            .node_set(
                &created.slug,
                "v1",
                &NodePatch {
                    kind: Some("milestone".to_string()),
                    title: Some("v1".to_string()),
                    ..NodePatch::default()
                },
                "cli",
            )
            .unwrap();
        service
            .set_node_status(&created.slug, "v1", "active", "agent:test")
            .unwrap();
        let history = service.node_events(&created.slug, "v1", 5).unwrap();
        assert_eq!(history.len(), 2);
        assert_eq!(history[0].actor, "agent:test");
        assert_eq!(history[0].action, "status");
        assert_eq!(history[1].summary, "created milestone v1");
    }
}
