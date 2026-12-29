//! Muse （宙斯） status, synced from the user's Muse agent as a JSON file.
//!
//! The writer (outside this app) drops `muse-status.json` into the app data
//! directory, next to `agent-status.json`. Shape:
//! `{ usagePercent, usageResetAt, extraTokensRemaining, state, statusText, updatedAt }`
//! with `state` one of `working` / `waiting` / `idle` and `updatedAt` in Unix
//! milliseconds. A missing, unreadable or stale (>10 min) file reads as
//! offline; nothing here ever errors the island.

use serde::{Deserialize, Serialize};
use std::{fs, path::Path};
use tauri::{AppHandle, Manager};

use super::snapshot::{current_unix_millis, ExternalAgentStatus};

pub(super) const MUSE_STATUS_FILE_NAME: &str = "muse-status.json";
const MUSE_STALE_AFTER_MS: i64 = 10 * 60 * 1000;

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct PersistedMuseStatus {
    usage_percent: Option<f64>,
    usage_reset_at: Option<String>,
    extra_tokens_remaining: Option<i64>,
    state: Option<String>,
    status_text: Option<String>,
    updated_at: i64,
}

/// What the frontend card shows. Mirrors MuseStatus in
/// src/features/agent-status/muse/api.ts.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MuseStatus {
    pub(super) online: bool,
    pub(super) usage_percent: Option<f64>,
    pub(super) usage_reset_at: Option<String>,
    pub(super) extra_tokens_remaining: Option<i64>,
    /// `working` / `waiting` / `idle`, or `offline` when stale or missing.
    pub(super) state: String,
    pub(super) status_text: Option<String>,
    pub(super) updated_at: i64,
}

fn offline() -> MuseStatus {
    MuseStatus {
        online: false,
        usage_percent: None,
        usage_reset_at: None,
        extra_tokens_remaining: None,
        state: "offline".to_string(),
        status_text: None,
        updated_at: 0,
    }
}

fn normalize(persisted: PersistedMuseStatus, now: i64) -> MuseStatus {
    if persisted.updated_at <= 0 || now - persisted.updated_at > MUSE_STALE_AFTER_MS {
        return offline();
    }
    let state = match persisted.state.as_deref() {
        Some("working") => "working",
        Some("waiting") => "waiting",
        _ => "idle",
    };
    MuseStatus {
        online: true,
        usage_percent: persisted
            .usage_percent
            .filter(|value| value.is_finite())
            .map(|value| value.clamp(0.0, 100.0)),
        usage_reset_at: persisted.usage_reset_at.filter(|text| !text.is_empty()),
        extra_tokens_remaining: persisted.extra_tokens_remaining.filter(|value| *value >= 0),
        state: state.to_string(),
        status_text: persisted.status_text.filter(|text| !text.is_empty()),
        updated_at: persisted.updated_at,
    }
}

pub(super) fn read_muse_status(app_dir: &Path) -> MuseStatus {
    let content = match fs::read_to_string(app_dir.join(MUSE_STATUS_FILE_NAME)) {
        Ok(content) => content,
        Err(_) => return offline(),
    };
    match serde_json::from_str::<PersistedMuseStatus>(&content) {
        Ok(persisted) => normalize(persisted, current_unix_millis()),
        Err(_) => offline(),
    }
}

/// The collapsed island's entry: working lights blue, waiting red, idle
/// green; offline contributes nothing, so a missing file never greys the
/// other agents' light.
pub(super) fn muse_external_status(app_dir: &Path) -> Option<ExternalAgentStatus> {
    let status = read_muse_status(app_dir);
    if !status.online {
        return None;
    }
    let phase = match status.state.as_str() {
        "working" => "running",
        "waiting" => "waiting",
        _ => "idle",
    };
    Some(ExternalAgentStatus {
        id: "muse/zeus".to_string(),
        name: "宙斯".to_string(),
        phase: phase.to_string(),
        task_id: None,
        updated_at: status.updated_at,
        title: status.status_text,
    })
}

#[tauri::command]
pub async fn get_muse_status(app: AppHandle) -> Result<MuseStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let app_dir = app
            .path()
            .app_data_dir()
            .map_err(|error| format!("Failed to resolve app data directory: {error}"))?;
        Ok(read_muse_status(&app_dir))
    })
    .await
    .map_err(|error| format!("Failed to join the Muse status task: {error}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn persisted(state: &str, updated_at: i64) -> PersistedMuseStatus {
        PersistedMuseStatus {
            usage_percent: Some(71.0),
            usage_reset_at: Some("2026-12-30T21:28:00+08:00".to_string()),
            extra_tokens_remaining: Some(4_000_000_000),
            state: Some(state.to_string()),
            status_text: Some("开发灵动岛模块".to_string()),
            updated_at,
        }
    }

    #[test]
    fn fresh_status_normalizes() {
        let status = normalize(persisted("working", 1_000), 2_000);
        assert!(status.online);
        assert_eq!(status.state, "working");
        assert_eq!(status.usage_percent, Some(71.0));
    }

    #[test]
    fn stale_status_reads_offline() {
        let status = normalize(persisted("working", 1_000), 1_000 + MUSE_STALE_AFTER_MS + 1);
        assert!(!status.online);
        assert_eq!(status.state, "offline");
    }

    #[test]
    fn unknown_state_reads_idle_and_percent_clamps() {
        let mut raw = persisted("bogus", 1_000);
        raw.usage_percent = Some(140.0);
        let status = normalize(raw, 2_000);
        assert_eq!(status.state, "idle");
        assert_eq!(status.usage_percent, Some(100.0));
    }
}
