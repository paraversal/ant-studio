//! Ant Studio's domain: projects, typed nodes and directed edges.
//!
//! There are no deadlines here. A node has a title, a kind, a status, a body and an
//! optional position; `created_at`/`updated_at` on the store rows are audit evidence.

use serde::{Deserialize, Serialize};

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum CoreError {
    #[error("{0}")]
    Validation(String),
    #[error("{0}")]
    NotFound(String),
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Slug(String);

impl Slug {
    pub fn parse(raw: &str) -> Result<Self, CoreError> {
        validate_slug(raw).map(Self)
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Display for Slug {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.0)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct NodeKey(String);

impl NodeKey {
    pub fn parse(raw: &str) -> Result<Self, CoreError> {
        validate_node_key(raw).map(Self)
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Display for NodeKey {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.0)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct StatusId(String);

impl StatusId {
    pub fn parse(raw: &str) -> Result<Self, CoreError> {
        validate_slug(raw).map(Self)
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Display for StatusId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.0)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Tone {
    Neutral,
    Active,
    Warning,
    Danger,
    Done,
}

impl Tone {
    pub fn needs_attention(self) -> bool {
        matches!(self, Self::Warning | Self::Danger)
    }

    pub fn is_active(self) -> bool {
        matches!(self, Self::Active)
    }

    pub fn is_done(self) -> bool {
        matches!(self, Self::Done)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Status {
    pub id: String,
    pub label: String,
    pub tone: Tone,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EdgeStyle {
    Solid,
    Dashed,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Project {
    pub id: i64,
    pub slug: String,
    pub name: String,
    pub path: Option<String>,
    pub description: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub archived_at: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NodeKind {
    pub id: i64,
    pub project_id: i64,
    pub slug: String,
    pub label: String,
    pub icon: String,
    pub statuses: Vec<Status>,
    pub default_status: String,
    pub position: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EdgeKind {
    pub id: i64,
    pub project_id: i64,
    pub slug: String,
    pub label: String,
    pub inverse_label: String,
    pub style: EdgeStyle,
    pub position: i64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Node {
    pub id: i64,
    pub project_id: i64,
    pub kind_id: i64,
    pub key: String,
    pub title: String,
    pub body: String,
    pub status: String,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Edge {
    pub id: i64,
    pub project_id: i64,
    pub kind_id: i64,
    pub from_node_id: i64,
    pub to_node_id: i64,
    pub note: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Event {
    pub id: i64,
    pub at: i64,
    pub actor: String,
    pub project_id: i64,
    pub entity: String,
    pub entity_id: i64,
    pub action: String,
    pub summary: String,
}

/// A seeded node kind. It is data, not an enum in the app.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DefaultKind {
    pub slug: &'static str,
    pub label: &'static str,
    pub icon: &'static str,
    pub statuses: Vec<Status>,
    pub default_status: &'static str,
    pub position: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DefaultEdgeKind {
    pub slug: &'static str,
    pub label: &'static str,
    pub inverse_label: &'static str,
    pub style: EdgeStyle,
    pub position: i64,
}

/// The one validation rule for slugs, node keys and status ids.
///
/// Lowercase ASCII letters, digits and single hyphens; starts with a letter; 1–40
/// characters. A node key and a status id use the same shape so agents can type them.
pub fn validate_slug(raw: &str) -> Result<String, CoreError> {
    let value = raw.trim();
    if value.is_empty() {
        return Err(CoreError::Validation("a slug is required".to_string()));
    }
    if value.chars().count() > 40 {
        return Err(CoreError::Validation(
            "a slug may be at most 40 characters".to_string(),
        ));
    }
    let mut previous_hyphen = false;
    for (index, character) in value.chars().enumerate() {
        let allowed = character.is_ascii_lowercase() || character.is_ascii_digit();
        if index == 0 {
            if !character.is_ascii_lowercase() {
                return Err(CoreError::Validation(
                    "a slug starts with a lowercase letter".to_string(),
                ));
            }
            continue;
        }
        if character == '-' {
            if previous_hyphen {
                return Err(CoreError::Validation(
                    "a slug has no doubled hyphen".to_string(),
                ));
            }
            previous_hyphen = true;
            continue;
        }
        if !allowed {
            return Err(CoreError::Validation(
                "a slug uses lowercase letters, digits and hyphens".to_string(),
            ));
        }
        previous_hyphen = false;
    }
    if value.ends_with('-') {
        return Err(CoreError::Validation(
            "a slug does not end with a hyphen".to_string(),
        ));
    }
    Ok(value.to_string())
}

pub fn validate_node_key(raw: &str) -> Result<String, CoreError> {
    validate_slug(raw).map_err(|error| match error {
        CoreError::Validation(message) => {
            CoreError::Validation(message.replace("slug", "node key"))
        }
        other => other,
    })
}

/// Normalize arbitrary text into a valid project slug or node key (1-40 lowercase chars).
pub fn slugify(value: &str) -> String {
    let mut out = String::new();
    let mut hyphen = false;
    for character in value.chars() {
        let character = character.to_ascii_lowercase();
        if character.is_ascii_alphanumeric() {
            if hyphen && !out.is_empty() {
                out.push('-');
            }
            hyphen = false;
            out.push(character);
        } else {
            hyphen = true;
        }
    }
    let trimmed = out.trim_matches('-');
    let candidate = if trimmed.is_empty() {
        "project".to_string()
    } else if trimmed
        .chars()
        .next()
        .is_some_and(|character| character.is_ascii_digit())
    {
        format!("p-{trimmed}")
    } else {
        trimmed.to_string()
    };
    let clipped: String = candidate.chars().take(40).collect();
    let final_slug = clipped.trim_end_matches('-');
    if final_slug.is_empty() {
        "project".to_string()
    } else {
        final_slug.to_string()
    }
}

fn utc_parts(epoch_ms: i64) -> (i64, i64, i64, i64, i64, i64) {
    let secs = epoch_ms.div_euclid(1_000);
    let days = secs.div_euclid(86_400);
    let sec_of_day = secs.rem_euclid(86_400);
    let hour = sec_of_day / 3_600;
    let minute = (sec_of_day % 3_600) / 60;
    let second = sec_of_day % 60;

    // Civil date conversion (Howard Hinnant's algorithm) in pure integer math.
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = mp + if mp < 10 { 3 } else { -9 };
    let year = y + if month <= 2 { 1 } else { 0 };
    (year, month, day, hour, minute, second)
}

pub fn format_utc_compact(epoch_ms: i64) -> String {
    let (year, month, day, hour, minute, second) = utc_parts(epoch_ms);
    format!("{year:04}{month:02}{day:02}T{hour:02}{minute:02}{second:02}Z")
}

pub fn format_utc_rfc3339(epoch_ms: i64) -> String {
    let (year, month, day, hour, minute, second) = utc_parts(epoch_ms);
    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}Z")
}

pub fn parse_utc_compact(raw: &str) -> Option<i64> {
    if raw.len() < 16 || !raw.as_bytes().get(8).is_some_and(|b| *b == b'T') {
        return None;
    }
    let z_pos = raw.find('Z')?;
    if z_pos != 15 {
        return None;
    }
    let year: i64 = raw[0..4].parse().ok()?;
    let month: i64 = raw[4..6].parse().ok()?;
    let day: i64 = raw[6..8].parse().ok()?;
    let hour: i64 = raw[9..11].parse().ok()?;
    let minute: i64 = raw[11..13].parse().ok()?;
    let second: i64 = raw[13..15].parse().ok()?;
    if !(1..=12).contains(&month)
        || !(1..=31).contains(&day)
        || hour > 23
        || minute > 59
        || second > 59
    {
        return None;
    }
    let y = year - if month <= 2 { 1 } else { 0 };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let doy = (153 * (month + if month > 2 { -3 } else { 9 }) + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146_097 + doe - 719_468;
    Some((days * 86_400 + hour * 3_600 + minute * 60 + second) * 1_000)
}

pub fn validate_title(raw: &str) -> Result<String, CoreError> {
    let title = raw.trim();
    if title.is_empty() {
        return Err(CoreError::Validation("a title is required".to_string()));
    }
    if title.chars().count() > 200 {
        return Err(CoreError::Validation(
            "a title may be at most 200 characters".to_string(),
        ));
    }
    if title.chars().any(char::is_control) {
        return Err(CoreError::Validation(
            "a title has a control character".to_string(),
        ));
    }
    Ok(title.to_string())
}

pub fn validate_body(raw: &str) -> Result<String, CoreError> {
    let body = raw.trim().to_string();
    if body.chars().count() > 20_000 {
        return Err(CoreError::Validation(
            "a body may be at most 20,000 characters".to_string(),
        ));
    }
    Ok(body)
}

pub fn validate_coordinates(x: Option<f64>, y: Option<f64>) -> Result<(), CoreError> {
    if x.is_some_and(|value| !value.is_finite()) || y.is_some_and(|value| !value.is_finite()) {
        return Err(CoreError::Validation(
            "positions must be finite numbers".to_string(),
        ));
    }
    Ok(())
}

pub fn validate_kind(statuses: &[Status], default_status: &str) -> Result<(), CoreError> {
    if statuses.is_empty() {
        return Err(CoreError::Validation(
            "a kind needs at least one status".to_string(),
        ));
    }
    let mut ids = std::collections::HashSet::new();
    for status in statuses {
        let id = validate_slug(&status.id)?;
        if !ids.insert(id) {
            return Err(CoreError::Validation(
                "status ids must be unique in a kind".to_string(),
            ));
        }
        if status.label.trim().is_empty() {
            return Err(CoreError::Validation(
                "a status label is required".to_string(),
            ));
        }
    }
    if !statuses.iter().any(|status| status.id == default_status) {
        return Err(CoreError::Validation(
            "the default status must be one of the kind's statuses".to_string(),
        ));
    }
    Ok(())
}

pub fn validate_status(statuses: &[Status], status: &str) -> Result<(), CoreError> {
    if statuses.iter().any(|candidate| candidate.id == status) {
        Ok(())
    } else {
        Err(CoreError::Validation(format!(
            "status {status:?} is not in the node's kind"
        )))
    }
}

fn status(id: &str, label: &str, tone: Tone) -> Status {
    Status {
        id: id.to_string(),
        label: label.to_string(),
        tone,
    }
}

pub fn default_node_kinds() -> Vec<DefaultKind> {
    vec![
        DefaultKind {
            slug: "phase",
            label: "Phase",
            icon: "layers",
            statuses: vec![
                status("planned", "Planned", Tone::Neutral),
                status("active", "Active", Tone::Active),
                status("done", "Done", Tone::Done),
            ],
            default_status: "planned",
            position: 0,
        },
        DefaultKind {
            slug: "milestone",
            label: "Milestone",
            icon: "flag",
            statuses: vec![
                status("planned", "Planned", Tone::Neutral),
                status("active", "Active", Tone::Active),
                status("done", "Done", Tone::Done),
                status("missed", "Missed", Tone::Danger),
            ],
            default_status: "planned",
            position: 1,
        },
        DefaultKind {
            slug: "gate",
            label: "Gate",
            icon: "shield-check",
            statuses: vec![
                status("open", "Open", Tone::Warning),
                status("passed", "Passed", Tone::Done),
                status("failed", "Failed", Tone::Danger),
            ],
            default_status: "open",
            position: 2,
        },
        DefaultKind {
            slug: "spike",
            label: "Spike",
            icon: "flask-conical",
            statuses: vec![
                status("question", "Question", Tone::Neutral),
                status("exploring", "Exploring", Tone::Active),
                status("answered", "Answered", Tone::Done),
                status("abandoned", "Abandoned", Tone::Neutral),
            ],
            default_status: "question",
            position: 3,
        },
        DefaultKind {
            slug: "task",
            label: "Task",
            icon: "list-checks",
            statuses: vec![
                status("todo", "Todo", Tone::Neutral),
                status("doing", "Doing", Tone::Active),
                status("blocked", "Blocked", Tone::Danger),
                status("done", "Done", Tone::Done),
            ],
            default_status: "todo",
            position: 4,
        },
        DefaultKind {
            slug: "decision",
            label: "Decision",
            icon: "scale",
            statuses: vec![
                status("proposed", "Proposed", Tone::Neutral),
                status("accepted", "Accepted", Tone::Done),
                status("rejected", "Rejected", Tone::Neutral),
                status("superseded", "Superseded", Tone::Neutral),
            ],
            default_status: "proposed",
            position: 5,
        },
        DefaultKind {
            slug: "release",
            label: "Release",
            icon: "package",
            statuses: vec![
                status("planned", "Planned", Tone::Neutral),
                status("building", "Building", Tone::Active),
                status("shipped", "Shipped", Tone::Done),
                status("pulled", "Pulled", Tone::Danger),
            ],
            default_status: "planned",
            position: 6,
        },
        DefaultKind {
            slug: "note",
            label: "Note",
            icon: "sticky-note",
            statuses: vec![
                status("open", "Open", Tone::Neutral),
                status("archived", "Archived", Tone::Neutral),
            ],
            default_status: "open",
            position: 7,
        },
    ]
}

pub fn default_edge_kinds() -> Vec<DefaultEdgeKind> {
    [
        ("contains", "contains", "part of", EdgeStyle::Solid),
        ("blocks", "blocks", "blocked by", EdgeStyle::Solid),
        ("depends-on", "depends on", "required by", EdgeStyle::Solid),
        ("validates", "validates", "validated by", EdgeStyle::Dashed),
        ("informs", "informs", "informed by", EdgeStyle::Dashed),
        (
            "supersedes",
            "supersedes",
            "superseded by",
            EdgeStyle::Dashed,
        ),
        ("relates-to", "relates to", "relates to", EdgeStyle::Dashed),
    ]
    .into_iter()
    .enumerate()
    .map(
        |(position, (slug, label, inverse_label, style))| DefaultEdgeKind {
            slug,
            label,
            inverse_label,
            style,
            position: position as i64,
        },
    )
    .collect()
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used)]

    use super::*;

    #[test]
    fn slugs_are_small_stable_keys() {
        for value in ["a", "v1-schema", "ant-center", "a1-b2"] {
            assert_eq!(validate_slug(value).unwrap(), value);
        }
        for value in ["", "A", "-a", "a-", "a--b", "a_b", "1a", &"a".repeat(41)] {
            assert!(validate_slug(value).is_err(), "{value:?}");
        }
    }

    #[test]
    fn titles_trim_and_reject_controls() {
        assert_eq!(validate_title("  v2 beta  ").unwrap(), "v2 beta");
        assert!(validate_title("   ").is_err());
        assert!(validate_title("a\u{7}b").is_err());
        assert!(validate_title(&"a".repeat(201)).is_err());
    }

    #[test]
    fn bodies_are_plain_text_with_a_ceiling() {
        assert_eq!(validate_body(" first\nsecond ").unwrap(), "first\nsecond");
        assert!(validate_body(&"a".repeat(20_001)).is_err());
    }

    #[test]
    fn default_kinds_are_well_formed() {
        for kind in default_node_kinds() {
            validate_kind(&kind.statuses, kind.default_status).unwrap();
            let unique: std::collections::HashSet<&str> = kind
                .statuses
                .iter()
                .map(|status| status.id.as_str())
                .collect();
            assert_eq!(unique.len(), kind.statuses.len(), "{}", kind.slug);
        }
        for edge in default_edge_kinds() {
            assert_eq!(validate_slug(edge.slug).unwrap(), edge.slug);
        }
    }

    #[test]
    fn kind_statuses_are_checked_against_the_default() {
        let statuses = vec![status("open", "Open", Tone::Warning)];
        assert!(validate_kind(&statuses, "missing").is_err());
        assert!(validate_status(&statuses, "open").is_ok());
        assert!(validate_status(&statuses, "closed").is_err());
    }

    #[test]
    fn coordinates_are_finite_when_present() {
        assert!(validate_coordinates(None, Some(1.0)).is_ok());
        assert!(validate_coordinates(Some(f64::INFINITY), None).is_err());
        assert!(validate_coordinates(None, Some(f64::NAN)).is_err());
    }

    #[test]
    fn utc_timestamps_format_consistently() {
        assert_eq!(format_utc_compact(0), "19700101T000000Z");
        assert_eq!(format_utc_rfc3339(0), "1970-01-01T00:00:00Z");
        assert_eq!(format_utc_compact(1_700_000_000_000), "20231114T221320Z");
        assert_eq!(
            format_utc_rfc3339(1_700_000_000_000),
            "2023-11-14T22:13:20Z"
        );
        assert_eq!(
            parse_utc_compact("20231114T221320Z"),
            Some(1_700_000_000_000)
        );
        assert_eq!(parse_utc_compact("20231114T221320-1Z"), None);
    }
}
