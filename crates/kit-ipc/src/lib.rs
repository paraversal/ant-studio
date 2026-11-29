// kit:kit-ipc@1.1.0 — library file, do not edit. Update with: kit update kit-ipc
//! The IPC transport contract shared by kit's desktop templates.

use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;

/// Machine-readable error class. The frontend switches on this, never on `message`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ErrorCode {
    Validation,
    NotFound,
    Conflict,
    InvalidState,
    Io,
    Cancelled,
    Internal,
}

/// What a rejected `invoke` carries.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct AppError {
    pub code: ErrorCode,
    /// Safe for display. Never contains SQL, file contents or personally identifying data.
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<serde_json::Value>,
    pub retryable: bool,
}

impl AppError {
    /// The app cannot reach its data yet.
    pub fn unavailable(message: impl Into<String>) -> Self {
        Self {
            code: ErrorCode::InvalidState,
            message: message.into(),
            details: None,
            retryable: false,
        }
    }

    /// Unexpected failure. The full error is logged under a short id that the user sees.
    pub fn internal(err: impl std::fmt::Display) -> Self {
        let log_id = next_log_id();
        tracing::error!(
            log_id = %log_id,
            error = %redact(&err.to_string()),
            "internal error"
        );
        Self {
            code: ErrorCode::Internal,
            message: format!("Unexpected error (ref {log_id})"),
            details: Some(serde_json::json!({ "logId": log_id })),
            retryable: false,
        }
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.message)
    }
}

impl std::error::Error for AppError {}

static LOG_COUNTER: AtomicU64 = AtomicU64::new(0);

fn next_log_id() -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_millis() as u64)
        .unwrap_or(0);
    let seq = LOG_COUNTER.fetch_add(1, Ordering::Relaxed);
    format!("{}-{}", base36(now), base36(seq))
}

fn base36(mut value: u64) -> String {
    const DIGITS: &[u8; 36] = b"0123456789abcdefghijklmnopqrstuvwxyz";
    if value == 0 {
        return "0".to_string();
    }
    let mut out = Vec::new();
    while value > 0 {
        out.push(DIGITS[(value % 36) as usize]);
        value /= 36;
    }
    out.reverse();
    String::from_utf8(out).unwrap_or_default()
}

/// Remove email addresses and the home-folder prefix before anything is logged or shown.
pub fn redact(input: &str) -> String {
    let mut out = redact_emails(input);
    for variable in ["HOME", "USERPROFILE"] {
        let home = std::env::var(variable).unwrap_or_default();
        let home = home.trim_end_matches(['/', '\\']);
        if !home.is_empty() {
            out = replace_folder(&out, home);
        }
    }
    out
}

/// Replace a folder's path where it ends as a path part, so the folder `ann` in `anna/x`
/// is left alone.
fn replace_folder(input: &str, folder: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(at) = rest.find(folder) {
        let after = &rest[at + folder.len()..];
        out.push_str(&rest[..at]);
        let ends = !after
            .starts_with(|ch: char| ch.is_alphanumeric() || matches!(ch, '_' | '-' | '.'))
            || after.starts_with(". ")
            || after == ".";
        out.push_str(if ends { "~" } else { folder });
        rest = after;
    }
    out.push_str(rest);
    out
}

/// Hide what is before the `@` of everything that reads as an address. The name can hold
/// any sign an address may; the domain needs a dot between two letters or digits.
fn redact_emails(input: &str) -> String {
    let in_name = |ch: char| ch.is_alphanumeric() || ".!#$%&'*+/=?^_`{|}~-".contains(ch);
    let in_domain = |ch: char| ch.is_alphanumeric() || matches!(ch, '.' | '-');
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(at) = rest.find('@') {
        let (before, after) = (&rest[..at], &rest[at + 1..]);
        let name = before.trim_end_matches(in_name);
        let domain_end = after.find(|ch| !in_domain(ch)).unwrap_or(after.len());
        let domain = after[..domain_end].trim_matches(['.', '-']);
        if name.len() < before.len() && domain.contains('.') {
            out.push_str(name);
            out.push_str("***@");
        } else {
            out.push_str(before);
            out.push('@');
        }
        rest = after;
    }
    out.push_str(rest);
    out
}

#[cfg(feature = "bridge")]
pub mod bridge;

#[cfg(test)]
mod tests {
    #![allow(clippy::expect_used, clippy::unwrap_used)]

    use super::*;

    #[test]
    fn redacts_addresses_but_not_things_that_only_look_like_them() {
        assert_eq!(
            redact("send to alice@example.com failed"),
            "send to ***@example.com failed"
        );
        assert_eq!(redact("no addresses here"), "no addresses here");
        assert_eq!(redact("a@b"), "a@b");
        assert_eq!(redact("@example.com"), "@example.com");
        for separator in [",", ";", ", ", "><", "|x:"] {
            let redacted = redact(&format!(
                "a.lice+tag@example.com{separator}bob@mail.example.org."
            ));
            assert!(!redacted.contains("lice"), "{redacted}");
            assert!(!redacted.contains("bob"), "{redacted}");
            assert!(redacted.contains("***@mail.example.org."), "{redacted}");
        }
        assert_eq!(redact("<ännä@example.com>"), "<***@example.com>");
    }

    #[test]
    fn redacts_the_home_folder() {
        let home = std::env::var("HOME").unwrap_or_default();
        if home.is_empty() {
            return;
        }
        let path = format!("{home}/Documents/notes.txt");
        assert_eq!(redact(&path), "~/Documents/notes.txt");
        assert_eq!(redact(&format!("in {home}.")), "in ~.");
        let other = format!("{home}x/secret");
        assert_eq!(redact(&other), other);
    }

    #[test]
    fn internal_errors_hide_the_cause_and_keep_a_log_id() {
        let error = AppError::internal("secret detail");
        assert_eq!(error.code, ErrorCode::Internal);
        assert!(!error.retryable);
        assert!(!error.message.contains("secret detail"));
        let details = error.details.expect("internal errors carry details");
        assert!(
            details
                .get("logId")
                .and_then(|value| value.as_str())
                .is_some()
        );
    }

    #[test]
    fn serialises_with_the_documented_shape() {
        let error = AppError {
            code: ErrorCode::Validation,
            message: "name is required".to_string(),
            details: Some(serde_json::json!({ "field": "name" })),
            retryable: false,
        };
        let value = serde_json::to_value(error).expect("error serialises");
        assert_eq!(value["code"], "VALIDATION");
        assert_eq!(value["message"], "name is required");
        assert_eq!(value["details"]["field"], "name");
        assert_eq!(value["retryable"], false);
    }
}
