#![allow(clippy::too_many_arguments)]
//! SQLite for Ant Studio. Forward-only migrations; every write is one transaction.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use ant_center_core::{
    DefaultEdgeKind, DefaultKind, Edge, EdgeKind, EdgeStyle, Event, Node, NodeKind, Project, Status,
};
use rusqlite::{Connection, OptionalExtension, params};

const MIGRATIONS: &[(&str, &str)] = &[(
    "0001_init",
    include_str!("../../../migrations/0001_init.sql"),
)];

#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    #[error("database: {0}")]
    Database(#[from] rusqlite::Error),
    #[error("database is busy")]
    Lock,
    #[error("{0} was not found")]
    NotFound(String),
    #[error("{0} already exists")]
    Conflict(String),
    #[error("{0} is still in use")]
    InUse(String),
    #[error("database is newer than this app")]
    NewerSchema,
}

pub struct Store {
    connection: Mutex<Connection>,
}

#[derive(Debug, Clone)]
pub struct NewProject {
    pub slug: String,
    pub name: String,
    pub path: Option<String>,
    pub description: String,
}

#[derive(Debug, Clone)]
pub struct NewNode {
    pub project_id: i64,
    pub kind_id: i64,
    pub key: String,
    pub title: String,
    pub body: String,
    pub status: String,
    pub x: Option<f64>,
    pub y: Option<f64>,
}

#[derive(Debug, Clone)]
pub struct ProjectStatusRow {
    pub kind_id: i64,
    pub key: String,
    pub title: String,
    pub status: String,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Default)]
pub struct DoctorReport {
    pub dangling_edges: Vec<i64>,
    pub cross_project_edges: Vec<i64>,
    pub unknown_statuses: Vec<String>,
    pub integrity: String,
}

impl Store {
    pub fn open(path: &Path) -> Result<Self, StoreError> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|error| {
                StoreError::Database(rusqlite::Error::ToSqlConversionFailure(Box::new(error)))
            })?;
        }
        let mut connection = Connection::open(path)?;
        connection.pragma_update(None, "foreign_keys", "ON")?;
        connection.pragma_update(None, "journal_mode", "WAL")?;
        connection.busy_timeout(std::time::Duration::from_secs(5))?;
        migrate(&mut connection, path)?;
        Ok(Self {
            connection: Mutex::new(connection),
        })
    }

    pub fn data_version(&self) -> Result<i64, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        Ok(connection.query_row("PRAGMA data_version", [], |row| row.get(0))?)
    }

    pub fn list_projects(&self) -> Result<Vec<Project>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let mut statement = connection.prepare(
            "SELECT id, slug, name, path, description, created_at, updated_at, archived_at
             FROM projects ORDER BY archived_at IS NOT NULL, name COLLATE NOCASE",
        )?;
        let rows = statement.query_map([], project_row)?;
        collect(rows)
    }

    pub fn project_by_slug(&self, slug: &str) -> Result<Option<Project>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        Ok(connection
            .query_row(
                "SELECT id, slug, name, path, description, created_at, updated_at, archived_at
                 FROM projects WHERE slug = ?1",
                [slug],
                project_row,
            )
            .optional()?)
    }

    pub fn project_by_path(&self, path: &str) -> Result<Option<Project>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        Ok(connection
            .query_row(
                "SELECT id, slug, name, path, description, created_at, updated_at, archived_at
                 FROM projects WHERE path = ?1",
                [path],
                project_row,
            )
            .optional()?)
    }

    pub fn create_project(
        &self,
        new: &NewProject,
        node_kinds: &[DefaultKind],
        edge_kinds: &[DefaultEdgeKind],
        actor: &str,
        now: i64,
    ) -> Result<Project, StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        transaction.execute(
            "INSERT INTO projects (slug, name, path, description, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
            params![new.slug, new.name, new.path, new.description, now],
        )?;
        let id = transaction.last_insert_rowid();
        for kind in node_kinds {
            insert_kind(&transaction, id, kind, now)?;
        }
        for kind in edge_kinds {
            insert_edge_kind(&transaction, id, kind, now)?;
        }
        record(
            &transaction,
            now,
            actor,
            id,
            "project",
            id,
            "created",
            format!("created project {}", new.slug),
        )?;
        transaction.commit()?;
        Ok(Project {
            id,
            slug: new.slug.clone(),
            name: new.name.clone(),
            path: new.path.clone(),
            description: new.description.clone(),
            created_at: now,
            updated_at: now,
            archived_at: None,
        })
    }

    pub fn update_project(
        &self,
        id: i64,
        name: &str,
        path: Option<&str>,
        description: &str,
        actor: &str,
        now: i64,
    ) -> Result<Project, StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let changed = transaction.execute(
            "UPDATE projects SET name = ?1, path = ?2, description = ?3, updated_at = ?4
             WHERE id = ?5",
            params![name, path, description, now, id],
        )?;
        if changed == 0 {
            return Err(StoreError::NotFound(format!("project {id}")));
        }
        let project = project_by_id(&transaction, id)?;
        record(
            &transaction,
            now,
            actor,
            id,
            "project",
            id,
            "updated",
            format!("updated project {}", project.slug),
        )?;
        transaction.commit()?;
        Ok(project)
    }

    pub fn archive_project(
        &self,
        id: i64,
        archived: bool,
        actor: &str,
        now: i64,
    ) -> Result<Project, StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let changed = transaction.execute(
            "UPDATE projects SET archived_at = ?1, updated_at = ?2 WHERE id = ?3",
            params![archived.then_some(now), now, id],
        )?;
        if changed == 0 {
            return Err(StoreError::NotFound(format!("project {id}")));
        }
        let project = project_by_id(&transaction, id)?;
        record(
            &transaction,
            now,
            actor,
            id,
            "project",
            id,
            if archived { "archived" } else { "unarchived" },
            format!(
                "{} project {}",
                if archived { "archived" } else { "unarchived" },
                project.slug
            ),
        )?;
        transaction.commit()?;
        Ok(project)
    }

    pub fn delete_project(&self, id: i64, actor: &str, now: i64) -> Result<(), StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let project = project_by_id(&transaction, id)?;
        record(
            &transaction,
            now,
            actor,
            id,
            "project",
            id,
            "deleted",
            format!("deleted project {}", project.slug),
        )?;
        transaction.execute("DELETE FROM projects WHERE id = ?1", [id])?;
        transaction.commit()?;
        Ok(())
    }

    pub fn list_kinds(&self, project_id: i64) -> Result<Vec<NodeKind>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let mut statement = connection.prepare(
            "SELECT id, project_id, slug, label, icon, statuses, default_status, position
             FROM node_kinds WHERE project_id = ?1 ORDER BY position, label COLLATE NOCASE",
        )?;
        let rows = statement.query_map([project_id], kind_row)?;
        collect(rows)
    }

    pub fn create_kind(
        &self,
        project_id: i64,
        slug: &str,
        label: &str,
        icon: &str,
        statuses: &[Status],
        default_status: &str,
        position: i64,
        actor: &str,
        now: i64,
    ) -> Result<NodeKind, StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let statuses_json = serde_json::to_string(statuses)
            .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))?;
        transaction.execute(
            "INSERT INTO node_kinds
             (project_id, slug, label, icon, statuses, default_status, position, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)",
            params![project_id, slug, label, icon, statuses_json, default_status, position, now],
        )?;
        let id = transaction.last_insert_rowid();
        record(
            &transaction,
            now,
            actor,
            project_id,
            "kind",
            id,
            "created",
            format!("created node kind {slug}"),
        )?;
        transaction.commit()?;
        Ok(NodeKind {
            id,
            project_id,
            slug: slug.to_string(),
            label: label.to_string(),
            icon: icon.to_string(),
            statuses: statuses.to_vec(),
            default_status: default_status.to_string(),
            position,
        })
    }

    pub fn update_kind(
        &self,
        id: i64,
        label: &str,
        icon: &str,
        statuses: &[Status],
        default_status: &str,
        position: i64,
        actor: &str,
        now: i64,
    ) -> Result<NodeKind, StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let statuses_json = serde_json::to_string(statuses)
            .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))?;
        let changed = transaction.execute(
            "UPDATE node_kinds
             SET label = ?1, icon = ?2, statuses = ?3, default_status = ?4, position = ?5, updated_at = ?6
             WHERE id = ?7",
            params![label, icon, statuses_json, default_status, position, now, id],
        )?;
        if changed == 0 {
            return Err(StoreError::NotFound(format!("node kind {id}")));
        }
        let kind = kind_by_id(&transaction, id)?;
        record(
            &transaction,
            now,
            actor,
            kind.project_id,
            "kind",
            id,
            "updated",
            format!("updated node kind {}", kind.slug),
        )?;
        transaction.commit()?;
        Ok(kind)
    }

    pub fn delete_kind(&self, id: i64, actor: &str, now: i64) -> Result<(), StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let kind = kind_by_id(&transaction, id)?;
        let used: i64 = transaction.query_row(
            "SELECT COUNT(*) FROM nodes WHERE kind_id = ?1",
            [id],
            |row| row.get(0),
        )?;
        if used > 0 {
            let noun = if used == 1 { "node" } else { "nodes" };
            return Err(StoreError::InUse(format!(
                "node kind {} is used by {used} {noun}",
                kind.slug
            )));
        }
        record(
            &transaction,
            now,
            actor,
            kind.project_id,
            "kind",
            id,
            "deleted",
            format!("deleted node kind {}", kind.slug),
        )?;
        transaction.execute("DELETE FROM node_kinds WHERE id = ?1", [id])?;
        transaction.commit()?;
        Ok(())
    }

    pub fn list_edge_kinds(&self, project_id: i64) -> Result<Vec<EdgeKind>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let mut statement = connection.prepare(
            "SELECT id, project_id, slug, label, inverse_label, style, position
             FROM edge_kinds WHERE project_id = ?1 ORDER BY position, label COLLATE NOCASE",
        )?;
        let rows = statement.query_map([project_id], edge_kind_row)?;
        collect(rows)
    }

    pub fn create_edge_kind(
        &self,
        project_id: i64,
        slug: &str,
        label: &str,
        inverse_label: &str,
        style: EdgeStyle,
        position: i64,
        actor: &str,
        now: i64,
    ) -> Result<EdgeKind, StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        transaction.execute(
            "INSERT INTO edge_kinds
             (project_id, slug, label, inverse_label, style, position, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
            params![
                project_id,
                slug,
                label,
                inverse_label,
                style.value(),
                position,
                now
            ],
        )?;
        let id = transaction.last_insert_rowid();
        record(
            &transaction,
            now,
            actor,
            project_id,
            "edgeKind",
            id,
            "created",
            format!("created edge kind {slug}"),
        )?;
        transaction.commit()?;
        Ok(EdgeKind {
            id,
            project_id,
            slug: slug.to_string(),
            label: label.to_string(),
            inverse_label: inverse_label.to_string(),
            style,
            position,
        })
    }

    pub fn update_edge_kind(
        &self,
        id: i64,
        label: &str,
        inverse_label: &str,
        style: EdgeStyle,
        position: i64,
        actor: &str,
        now: i64,
    ) -> Result<EdgeKind, StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let changed = transaction.execute(
            "UPDATE edge_kinds
             SET label = ?1, inverse_label = ?2, style = ?3, position = ?4, updated_at = ?5
             WHERE id = ?6",
            params![label, inverse_label, style.value(), position, now, id],
        )?;
        if changed == 0 {
            return Err(StoreError::NotFound(format!("edge kind {id}")));
        }
        let kind = edge_kind_by_id(&transaction, id)?;
        record(
            &transaction,
            now,
            actor,
            kind.project_id,
            "edgeKind",
            id,
            "updated",
            format!("updated edge kind {}", kind.slug),
        )?;
        transaction.commit()?;
        Ok(kind)
    }

    pub fn delete_edge_kind(&self, id: i64, actor: &str, now: i64) -> Result<(), StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let kind = edge_kind_by_id(&transaction, id)?;
        let used: i64 = transaction.query_row(
            "SELECT COUNT(*) FROM edges WHERE kind_id = ?1",
            [id],
            |row| row.get(0),
        )?;
        if used > 0 {
            let noun = if used == 1 { "edge" } else { "edges" };
            return Err(StoreError::InUse(format!(
                "edge kind {} is used by {used} {noun}",
                kind.slug
            )));
        }
        record(
            &transaction,
            now,
            actor,
            kind.project_id,
            "edgeKind",
            id,
            "deleted",
            format!("deleted edge kind {}", kind.slug),
        )?;
        transaction.execute("DELETE FROM edge_kinds WHERE id = ?1", [id])?;
        transaction.commit()?;
        Ok(())
    }

    pub fn list_nodes(&self, project_id: i64) -> Result<Vec<Node>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let mut statement = connection.prepare(
            "SELECT id, project_id, kind_id, key, title, body, status, x, y, created_at, updated_at
             FROM nodes WHERE project_id = ?1 ORDER BY key COLLATE NOCASE",
        )?;
        let rows = statement.query_map([project_id], node_row)?;
        collect(rows)
    }

    pub fn node_status_rows(&self, project_id: i64) -> Result<Vec<ProjectStatusRow>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let mut statement = connection.prepare(
            "SELECT kind_id, key, title, status, updated_at FROM nodes
             WHERE project_id = ?1 ORDER BY key COLLATE NOCASE",
        )?;
        let rows = statement.query_map([project_id], |row| {
            Ok(ProjectStatusRow {
                kind_id: row.get(0)?,
                key: row.get(1)?,
                title: row.get(2)?,
                status: row.get(3)?,
                updated_at: row.get(4)?,
            })
        })?;
        collect(rows)
    }

    pub fn node_by_key(&self, project_id: i64, key: &str) -> Result<Option<Node>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        Ok(connection
            .query_row(
                "SELECT id, project_id, kind_id, key, title, body, status, x, y, created_at, updated_at
                 FROM nodes WHERE project_id = ?1 AND key = ?2",
                params![project_id, key],
                node_row,
            )
            .optional()?)
    }

    pub fn create_node(&self, new: &NewNode, actor: &str, now: i64) -> Result<Node, StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        transaction.execute(
            "INSERT INTO nodes
             (project_id, kind_id, key, title, body, status, x, y, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)",
            params![
                new.project_id,
                new.kind_id,
                new.key,
                new.title,
                new.body,
                new.status,
                new.x,
                new.y,
                now
            ],
        )?;
        let id = transaction.last_insert_rowid();
        let kind_slug = kind_by_id(&transaction, new.kind_id)?.slug;
        record(
            &transaction,
            now,
            actor,
            new.project_id,
            "node",
            id,
            "created",
            format!("created {kind_slug} {}", new.key),
        )?;
        transaction.commit()?;
        Ok(Node {
            id,
            project_id: new.project_id,
            kind_id: new.kind_id,
            key: new.key.clone(),
            title: new.title.clone(),
            body: new.body.clone(),
            status: new.status.clone(),
            x: new.x,
            y: new.y,
            created_at: now,
            updated_at: now,
        })
    }

    pub fn update_node(
        &self,
        id: i64,
        kind_id: i64,
        title: &str,
        body: &str,
        status: &str,
        x: Option<f64>,
        y: Option<f64>,
        actor: &str,
        now: i64,
    ) -> Result<Node, StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let changed = transaction.execute(
            "UPDATE nodes
             SET kind_id = ?1, title = ?2, body = ?3, status = ?4, x = ?5, y = ?6, updated_at = ?7
             WHERE id = ?8",
            params![kind_id, title, body, status, x, y, now, id],
        )?;
        if changed == 0 {
            return Err(StoreError::NotFound(format!("node {id}")));
        }
        let node = node_by_id(&transaction, id)?;
        record(
            &transaction,
            now,
            actor,
            node.project_id,
            "node",
            id,
            "updated",
            format!("updated node {}", node.key),
        )?;
        transaction.commit()?;
        Ok(node)
    }

    pub fn set_node_status(
        &self,
        id: i64,
        status: &str,
        actor: &str,
        now: i64,
    ) -> Result<Node, StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let changed = transaction.execute(
            "UPDATE nodes SET status = ?1, updated_at = ?2 WHERE id = ?3",
            params![status, now, id],
        )?;
        if changed == 0 {
            return Err(StoreError::NotFound(format!("node {id}")));
        }
        let node = node_by_id(&transaction, id)?;
        record(
            &transaction,
            now,
            actor,
            node.project_id,
            "node",
            id,
            "status",
            format!("set status of {} to {status}", node.key),
        )?;
        transaction.commit()?;
        Ok(node)
    }

    pub fn set_node_position(
        &self,
        id: i64,
        x: Option<f64>,
        y: Option<f64>,
        actor: &str,
        now: i64,
    ) -> Result<Node, StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let changed = transaction.execute(
            "UPDATE nodes SET x = ?1, y = ?2, updated_at = ?3 WHERE id = ?4",
            params![x, y, now, id],
        )?;
        if changed == 0 {
            return Err(StoreError::NotFound(format!("node {id}")));
        }
        let node = node_by_id(&transaction, id)?;
        record(
            &transaction,
            now,
            actor,
            node.project_id,
            "node",
            id,
            "position",
            format!("moved node {}", node.key),
        )?;
        transaction.commit()?;
        Ok(node)
    }

    pub fn delete_node(&self, id: i64, actor: &str, now: i64) -> Result<(), StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let node = node_by_id(&transaction, id)?;
        record(
            &transaction,
            now,
            actor,
            node.project_id,
            "node",
            id,
            "deleted",
            format!("deleted node {}", node.key),
        )?;
        transaction.execute("DELETE FROM nodes WHERE id = ?1", [id])?;
        transaction.commit()?;
        Ok(())
    }

    pub fn list_edges(&self, project_id: i64) -> Result<Vec<Edge>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let mut statement = connection.prepare(
            "SELECT id, project_id, kind_id, from_node_id, to_node_id, note, created_at, updated_at
             FROM edges WHERE project_id = ?1 ORDER BY id",
        )?;
        let rows = statement.query_map([project_id], edge_row)?;
        collect(rows)
    }

    pub fn edge_between(
        &self,
        project_id: i64,
        kind_id: i64,
        from_node_id: i64,
        to_node_id: i64,
    ) -> Result<Option<Edge>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        Ok(connection
            .query_row(
                "SELECT id, project_id, kind_id, from_node_id, to_node_id, note, created_at, updated_at
                 FROM edges WHERE project_id = ?1 AND kind_id = ?2 AND from_node_id = ?3 AND to_node_id = ?4",
                params![project_id, kind_id, from_node_id, to_node_id],
                edge_row,
            )
            .optional()?)
    }

    pub fn upsert_edge(
        &self,
        project_id: i64,
        kind_id: i64,
        from_node_id: i64,
        to_node_id: i64,
        note: &str,
        actor: &str,
        now: i64,
    ) -> Result<(Edge, bool), StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let existing: Option<i64> = transaction
            .query_row(
                "SELECT id FROM edges
                 WHERE project_id = ?1 AND kind_id = ?2 AND from_node_id = ?3 AND to_node_id = ?4",
                params![project_id, kind_id, from_node_id, to_node_id],
                |row| row.get(0),
            )
            .optional()?;
        let (id, created) = if let Some(id) = existing {
            transaction.execute(
                "UPDATE edges SET note = ?1, updated_at = ?2 WHERE id = ?3",
                params![note, now, id],
            )?;
            (id, false)
        } else {
            transaction.execute(
                "INSERT INTO edges
                 (project_id, kind_id, from_node_id, to_node_id, note, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)",
                params![project_id, kind_id, from_node_id, to_node_id, note, now],
            )?;
            (transaction.last_insert_rowid(), true)
        };
        let edge = edge_by_id(&transaction, id)?;
        let from_key = node_by_id(&transaction, edge.from_node_id)?.key;
        let to_key = node_by_id(&transaction, edge.to_node_id)?.key;
        let edge_kind = edge_kind_by_id(&transaction, edge.kind_id)?.slug;
        record(
            &transaction,
            now,
            actor,
            project_id,
            "edge",
            id,
            if created { "created" } else { "updated" },
            format!(
                "{} {from_key} {edge_kind} {to_key}",
                if created { "linked" } else { "updated link" }
            ),
        )?;
        transaction.commit()?;
        Ok((edge, created))
    }

    pub fn delete_edge(&self, id: i64, actor: &str, now: i64) -> Result<(), StoreError> {
        let mut connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let transaction = connection.transaction()?;
        let edge = edge_by_id(&transaction, id)?;
        let from_key = node_by_id(&transaction, edge.from_node_id)?.key;
        let to_key = node_by_id(&transaction, edge.to_node_id)?.key;
        let edge_kind = edge_kind_by_id(&transaction, edge.kind_id)?.slug;
        record(
            &transaction,
            now,
            actor,
            edge.project_id,
            "edge",
            id,
            "deleted",
            format!("unlinked {from_key} {edge_kind} {to_key}"),
        )?;
        transaction.execute("DELETE FROM edges WHERE id = ?1", [id])?;
        transaction.commit()?;
        Ok(())
    }

    pub fn recent_events(
        &self,
        project_id: Option<i64>,
        limit: i64,
    ) -> Result<Vec<Event>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        match project_id {
            Some(project_id) => {
                let mut statement = connection.prepare(
                    "SELECT id, at, actor, project_id, entity, entity_id, action, summary
                     FROM events WHERE project_id = ?1 ORDER BY at DESC, id DESC LIMIT ?2",
                )?;
                let rows = statement.query_map(params![project_id, limit], event_row)?;
                collect(rows)
            }
            None => {
                let mut statement = connection.prepare(
                    "SELECT id, at, actor, project_id, entity, entity_id, action, summary
                     FROM events ORDER BY at DESC, id DESC LIMIT ?1",
                )?;
                let rows = statement.query_map([limit], event_row)?;
                collect(rows)
            }
        }
    }

    pub fn node_events(
        &self,
        project_id: i64,
        node_id: i64,
        limit: i64,
    ) -> Result<Vec<Event>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let mut statement = connection.prepare(
            "SELECT id, at, actor, project_id, entity, entity_id, action, summary
             FROM events
             WHERE project_id = ?1 AND entity = 'node' AND entity_id = ?2
             ORDER BY at DESC, id DESC LIMIT ?3",
        )?;
        let rows = statement.query_map(params![project_id, node_id, limit], event_row)?;
        collect(rows)
    }

    pub fn latest_event_at(&self, project_id: i64) -> Result<Option<i64>, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        Ok(connection
            .query_row(
                "SELECT MAX(at) FROM events WHERE project_id = ?1",
                [project_id],
                |row| row.get(0),
            )
            .optional()?
            .flatten())
    }

    pub fn backup(&self, path: &Path) -> Result<(), StoreError> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|error| {
                StoreError::Database(rusqlite::Error::ToSqlConversionFailure(Box::new(error)))
            })?;
        }
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        connection.execute("VACUUM INTO ?1", [path.to_string_lossy()])?;
        Ok(())
    }

    pub fn doctor(&self) -> Result<DoctorReport, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        let mut report = DoctorReport {
            integrity: connection.query_row("PRAGMA integrity_check", [], |row| row.get(0))?,
            dangling_edges: scalar_ids(
                &connection,
                "SELECT e.id FROM edges e
                 LEFT JOIN nodes f ON f.id = e.from_node_id
                 LEFT JOIN nodes t ON t.id = e.to_node_id
                 WHERE f.id IS NULL OR t.id IS NULL",
            )?,
            cross_project_edges: scalar_ids(
                &connection,
                "SELECT e.id FROM edges e
                 JOIN nodes f ON f.id = e.from_node_id
                 JOIN nodes t ON t.id = e.to_node_id
                 WHERE e.project_id != f.project_id OR e.project_id != t.project_id
                    OR f.project_id != t.project_id",
            )?,
            ..DoctorReport::default()
        };
        let mut statement = connection.prepare(
            "SELECT n.key, n.status, k.statuses FROM nodes n
             JOIN node_kinds k ON k.id = n.kind_id",
        )?;
        let rows = statement.query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        })?;
        for row in rows {
            let (key, status, statuses) = row?;
            let statuses: Vec<Status> = serde_json::from_str(&statuses).unwrap_or_default();
            if !statuses.iter().any(|candidate| candidate.id == status) {
                report.unknown_statuses.push(key);
            }
        }
        Ok(report)
    }

    pub fn node_count(&self, project_id: i64) -> Result<i64, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        Ok(connection.query_row(
            "SELECT COUNT(*) FROM nodes WHERE project_id = ?1",
            [project_id],
            |row| row.get(0),
        )?)
    }

    pub fn count_edges(&self, project_id: i64) -> Result<i64, StoreError> {
        let connection = self.connection.lock().map_err(|_| StoreError::Lock)?;
        Ok(connection.query_row(
            "SELECT COUNT(*) FROM edges WHERE project_id = ?1",
            [project_id],
            |row| row.get(0),
        )?)
    }
}

trait EdgeStyleSql {
    fn value(self) -> &'static str;
}

impl EdgeStyleSql for EdgeStyle {
    fn value(self) -> &'static str {
        match self {
            Self::Solid => "solid",
            Self::Dashed => "dashed",
        }
    }
}

fn collect<T>(
    rows: rusqlite::MappedRows<'_, impl FnMut(&rusqlite::Row<'_>) -> rusqlite::Result<T>>,
) -> Result<Vec<T>, StoreError> {
    let mut values = Vec::new();
    for row in rows {
        values.push(row?);
    }
    Ok(values)
}

fn project_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Project> {
    Ok(Project {
        id: row.get(0)?,
        slug: row.get(1)?,
        name: row.get(2)?,
        path: row.get(3)?,
        description: row.get(4)?,
        created_at: row.get(5)?,
        updated_at: row.get(6)?,
        archived_at: row.get(7)?,
    })
}

fn kind_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<NodeKind> {
    let statuses: String = row.get(5)?;
    Ok(NodeKind {
        id: row.get(0)?,
        project_id: row.get(1)?,
        slug: row.get(2)?,
        label: row.get(3)?,
        icon: row.get(4)?,
        statuses: serde_json::from_str(&statuses).unwrap_or_default(),
        default_status: row.get(6)?,
        position: row.get(7)?,
    })
}

fn edge_kind_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<EdgeKind> {
    let style: String = row.get(5)?;
    Ok(EdgeKind {
        id: row.get(0)?,
        project_id: row.get(1)?,
        slug: row.get(2)?,
        label: row.get(3)?,
        inverse_label: row.get(4)?,
        style: if style == "dashed" {
            EdgeStyle::Dashed
        } else {
            EdgeStyle::Solid
        },
        position: row.get(6)?,
    })
}

fn node_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Node> {
    Ok(Node {
        id: row.get(0)?,
        project_id: row.get(1)?,
        kind_id: row.get(2)?,
        key: row.get(3)?,
        title: row.get(4)?,
        body: row.get(5)?,
        status: row.get(6)?,
        x: row.get(7)?,
        y: row.get(8)?,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
    })
}

fn edge_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Edge> {
    Ok(Edge {
        id: row.get(0)?,
        project_id: row.get(1)?,
        kind_id: row.get(2)?,
        from_node_id: row.get(3)?,
        to_node_id: row.get(4)?,
        note: row.get(5)?,
        created_at: row.get(6)?,
        updated_at: row.get(7)?,
    })
}

fn event_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Event> {
    Ok(Event {
        id: row.get(0)?,
        at: row.get(1)?,
        actor: row.get(2)?,
        project_id: row.get(3)?,
        entity: row.get(4)?,
        entity_id: row.get(5)?,
        action: row.get(6)?,
        summary: row.get(7)?,
    })
}

fn project_by_id(connection: &Connection, id: i64) -> Result<Project, StoreError> {
    connection
        .query_row(
            "SELECT id, slug, name, path, description, created_at, updated_at, archived_at
             FROM projects WHERE id = ?1",
            [id],
            project_row,
        )
        .optional()?
        .ok_or_else(|| StoreError::NotFound(format!("project {id}")))
}

fn kind_by_id(connection: &Connection, id: i64) -> Result<NodeKind, StoreError> {
    connection
        .query_row(
            "SELECT id, project_id, slug, label, icon, statuses, default_status, position
             FROM node_kinds WHERE id = ?1",
            [id],
            kind_row,
        )
        .optional()?
        .ok_or_else(|| StoreError::NotFound(format!("node kind {id}")))
}

fn edge_kind_by_id(connection: &Connection, id: i64) -> Result<EdgeKind, StoreError> {
    connection
        .query_row(
            "SELECT id, project_id, slug, label, inverse_label, style, position
             FROM edge_kinds WHERE id = ?1",
            [id],
            edge_kind_row,
        )
        .optional()?
        .ok_or_else(|| StoreError::NotFound(format!("edge kind {id}")))
}

fn node_by_id(connection: &Connection, id: i64) -> Result<Node, StoreError> {
    connection
        .query_row(
            "SELECT id, project_id, kind_id, key, title, body, status, x, y, created_at, updated_at
             FROM nodes WHERE id = ?1",
            [id],
            node_row,
        )
        .optional()?
        .ok_or_else(|| StoreError::NotFound(format!("node {id}")))
}

fn edge_by_id(connection: &Connection, id: i64) -> Result<Edge, StoreError> {
    connection
        .query_row(
            "SELECT id, project_id, kind_id, from_node_id, to_node_id, note, created_at, updated_at
             FROM edges WHERE id = ?1",
            [id],
            edge_row,
        )
        .optional()?
        .ok_or_else(|| StoreError::NotFound(format!("edge {id}")))
}

fn insert_kind(
    connection: &Connection,
    project_id: i64,
    kind: &DefaultKind,
    now: i64,
) -> Result<(), StoreError> {
    let statuses = serde_json::to_string(&kind.statuses)
        .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))?;
    connection.execute(
        "INSERT INTO node_kinds
         (project_id, slug, label, icon, statuses, default_status, position, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)",
        params![
            project_id,
            kind.slug,
            kind.label,
            kind.icon,
            statuses,
            kind.default_status,
            kind.position,
            now
        ],
    )?;
    Ok(())
}

fn insert_edge_kind(
    connection: &Connection,
    project_id: i64,
    kind: &DefaultEdgeKind,
    now: i64,
) -> Result<(), StoreError> {
    connection.execute(
        "INSERT INTO edge_kinds
         (project_id, slug, label, inverse_label, style, position, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
        params![
            project_id,
            kind.slug,
            kind.label,
            kind.inverse_label,
            kind.style.value(),
            kind.position,
            now
        ],
    )?;
    Ok(())
}

fn record(
    connection: &Connection,
    at: i64,
    actor: &str,
    project_id: i64,
    entity: &str,
    entity_id: i64,
    action: &str,
    summary: String,
) -> Result<(), StoreError> {
    connection.execute(
        "INSERT INTO events (at, actor, project_id, entity, entity_id, action, summary)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![at, actor, project_id, entity, entity_id, action, summary],
    )?;
    Ok(())
}

fn scalar_ids(connection: &Connection, sql: &str) -> Result<Vec<i64>, StoreError> {
    let mut statement = connection.prepare(sql)?;
    let rows = statement.query_map([], |row| row.get(0))?;
    let mut ids = Vec::new();
    for row in rows {
        ids.push(row?);
    }
    Ok(ids)
}

fn migrate(connection: &mut Connection, path: &Path) -> Result<(), StoreError> {
    connection.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY NOT NULL)",
    )?;
    let applied_count: i64 =
        connection.query_row("SELECT COUNT(*) FROM schema_migrations", [], |row| {
            row.get(0)
        })?;
    let known: Vec<String> = MIGRATIONS
        .iter()
        .map(|(version, _)| (*version).to_string())
        .collect();
    let versions: Vec<String> = {
        let mut statement = connection.prepare("SELECT version FROM schema_migrations")?;
        let rows = statement.query_map([], |row| row.get::<_, String>(0))?;
        rows.collect::<Result<_, _>>()?
    };
    for version in versions {
        if !known.contains(&version) {
            return Err(StoreError::NewerSchema);
        }
    }
    let pending = MIGRATIONS.iter().any(|(version, _)| {
        !connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = ?1)",
                [version],
                |row| row.get::<_, bool>(0),
            )
            .unwrap_or(false)
    });
    if applied_count > 0 && pending && path.exists() {
        let backup = backup_path(path);
        connection.execute("VACUUM INTO ?1", [backup.to_string_lossy()])?;
        prune_backups(&backup)?;
    }
    for (version, sql) in MIGRATIONS {
        let applied: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = ?1)",
            [version],
            |row| row.get(0),
        )?;
        if applied {
            continue;
        }
        let transaction = connection.transaction()?;
        transaction.execute_batch(sql)?;
        transaction.execute(
            "INSERT INTO schema_migrations (version) VALUES (?1)",
            [version],
        )?;
        transaction.commit()?;
    }
    Ok(())
}

fn backup_path(database: &Path) -> PathBuf {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_millis())
        .unwrap_or_default();
    database
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join("backups")
        .join(format!("ant-{stamp}.db"))
}

fn prune_backups(created: &Path) -> Result<(), StoreError> {
    let Some(parent) = created.parent() else {
        return Ok(());
    };
    let mut backups: Vec<PathBuf> = std::fs::read_dir(parent)
        .map_err(|error| {
            StoreError::Database(rusqlite::Error::ToSqlConversionFailure(Box::new(error)))
        })?
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|value| value == "db"))
        .collect();
    backups.sort();
    while backups.len() > 7 {
        let oldest = backups.remove(0);
        let _ = std::fs::remove_file(oldest);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used)]

    use ant_center_core::{default_edge_kinds, default_node_kinds, Status, Tone};
    use tempfile::TempDir;

    use super::*;

    fn store() -> (TempDir, Store) {
        let dir = TempDir::new().unwrap();
        let store = Store::open(&dir.path().join("ant.db")).unwrap();
        (dir, store)
    }

    fn project(store: &Store) -> Project {
        store
            .create_project(
                &NewProject {
                    slug: "lancelot".to_string(),
                    name: "Lancelot".to_string(),
                    path: None,
                    description: String::new(),
                },
                &default_node_kinds(),
                &default_edge_kinds(),
                "test",
                1_700_000_000_000,
            )
            .unwrap()
    }

    fn kind(store: &Store, project: &Project, slug: &str) -> NodeKind {
        store
            .list_kinds(project.id)
            .unwrap()
            .into_iter()
            .find(|kind| kind.slug == slug)
            .unwrap()
    }

    fn node(store: &Store, project: &Project, kind: &NodeKind, key: &str) -> Node {
        store
            .create_node(
                &NewNode {
                    project_id: project.id,
                    kind_id: kind.id,
                    key: key.to_string(),
                    title: key.to_string(),
                    body: String::new(),
                    status: kind.default_status.clone(),
                    x: None,
                    y: None,
                },
                "test",
                1_700_000_000_001,
            )
            .unwrap()
    }

    #[test]
    fn creates_a_project_with_defaults() {
        let (_dir, store) = store();
        let project = project(&store);
        assert_eq!(store.list_projects().unwrap(), vec![project.clone()]);
        assert_eq!(store.list_kinds(project.id).unwrap().len(), 8);
        assert_eq!(store.list_edge_kinds(project.id).unwrap().len(), 7);
        let events = store.recent_events(Some(project.id), 5).unwrap();
        assert_eq!(events[0].action, "created");
    }

    #[test]
    fn nodes_and_edges_round_trip() {
        let (_dir, store) = store();
        let project = project(&store);
        let milestone_kind = kind(&store, &project, "milestone");
        let milestone_node = node(&store, &project, &milestone_kind, "v2-schema");
        let task_kind = kind(&store, &project, "task");
        let task_node = node(&store, &project, &task_kind, "export-json");
        let edge_kind = store
            .list_edge_kinds(project.id)
            .unwrap()
            .into_iter()
            .find(|kind| kind.slug == "depends-on")
            .unwrap();
        let (edge, created) = store
            .upsert_edge(
                project.id,
                edge_kind.id,
                task_node.id,
                milestone_node.id,
                "needs the schema",
                "test",
                1_700_000_000_002,
            )
            .unwrap();
        assert!(created);
        assert_eq!(store.list_edges(project.id).unwrap(), vec![edge.clone()]);
        let (updated, created) = store
            .upsert_edge(
                project.id,
                edge_kind.id,
                task_node.id,
                milestone_node.id,
                "updated note",
                "test",
                1_700_000_000_003,
            )
            .unwrap();
        assert!(!created);
        assert_eq!(updated.id, edge.id);
        assert_eq!(
            store.list_edges(project.id).unwrap()[0].note,
            "updated note"
        );
    }

    #[test]
    fn kind_deletion_is_refused_while_used() {
        let (_dir, store) = store();
        let project = project(&store);
        let kind = kind(&store, &project, "task");
        node(&store, &project, &kind, "a-task");
        assert!(matches!(
            store.delete_kind(kind.id, "test", 2),
            Err(StoreError::InUse(_))
        ));
    }

    #[test]
    fn deleting_a_node_cascades_its_edges() {
        let (_dir, store) = store();
        let project = project(&store);
        let kind = kind(&store, &project, "task");
        let a = node(&store, &project, &kind, "a");
        let b = node(&store, &project, &kind, "b");
        let edge_kind = store.list_edge_kinds(project.id).unwrap()[0].clone();
        store
            .upsert_edge(project.id, edge_kind.id, a.id, b.id, "", "test", 2)
            .unwrap();
        store.delete_node(a.id, "test", 3).unwrap();
        assert!(store.list_edges(project.id).unwrap().is_empty());
    }

    #[test]
    fn status_rows_carry_attention_and_last_event() {
        let (_dir, store) = store();
        let project = project(&store);
        let kind = kind(&store, &project, "gate");
        node(&store, &project, &kind, "gate-v2");
        assert_eq!(
            store.node_status_rows(project.id).unwrap()[0].status,
            "open"
        );
        assert!(store.latest_event_at(project.id).unwrap().is_some());
    }

    #[test]
    fn backup_and_data_version_work() {
        let dir = TempDir::new().unwrap();
        let path = dir.path().join("ant.db");
        let store = Store::open(&path).unwrap();
        let observer = Store::open(&path).unwrap();
        let project = project(&store);
        let before = observer.data_version().unwrap();
        node(&store, &project, &kind(&store, &project, "task"), "a");
        assert_ne!(observer.data_version().unwrap(), before);
        let backup = dir.path().join("backup.db");
        store.backup(&backup).unwrap();
        assert!(backup.exists());
    }

    #[test]
    fn doctor_reports_unknown_status() {
        let (_dir, store) = store();
        let project = project(&store);
        let kind = kind(&store, &project, "task");
        node(&store, &project, &kind, "a");
        let connection = store.connection.lock().unwrap();
        connection
            .execute("UPDATE nodes SET status = 'missing' WHERE key = 'a'", [])
            .unwrap();
        drop(connection);
        let report = store.doctor().unwrap();
        assert_eq!(report.unknown_statuses, vec!["a"]);
    }

    #[test]
    fn custom_kind_round_trips_statuses() {
        let (_dir, store) = store();
        let project = project(&store);
        let statuses = vec![
            Status {
                id: "idea".to_string(),
                label: "Idea".to_string(),
                tone: Tone::Neutral,
            },
            Status {
                id: "running".to_string(),
                label: "Running".to_string(),
                tone: Tone::Active,
            },
        ];
        let kind = store
            .create_kind(
                project.id,
                "experiment",
                "Experiment",
                "flask-conical",
                &statuses,
                "idea",
                9,
                "test",
                5,
            )
            .unwrap();
        assert_eq!(kind.statuses, statuses);
        assert!(store.delete_kind(kind.id, "test", 6).is_ok());
    }
}
