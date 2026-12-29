//! FIclash (mihomo) status and mode switch via its external-controller API.
//!
//! The API address and secret come from the island's own settings (filled in
//! by the user, stored only on this machine); they are passed per call and
//! never logged or persisted here. An unreachable controller reads offline.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;

/// What the frontend card shows. Mirrors FiclashStatus in
/// src/features/agent-status/muse/api.ts.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FiclashStatus {
    pub(super) online: bool,
    /// `rule` / `direct` / `global`, empty when offline.
    pub(super) mode: String,
    pub(super) node: Option<String>,
    pub(super) delay_ms: Option<i64>,
}

fn offline() -> FiclashStatus {
    FiclashStatus {
        online: false,
        mode: String::new(),
        node: None,
        delay_ms: None,
    }
}

#[derive(Debug, Deserialize)]
struct Configs {
    #[serde(default)]
    mode: String,
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(3))
        .build()
        .map_err(|error| format!("Failed to build HTTP client: {error}"))
}

fn base(api_url: &str) -> String {
    let trimmed = api_url.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        "http://127.0.0.1:9090".to_string()
    } else if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        trimmed.to_string()
    } else {
        format!("http://{trimmed}")
    }
}

async fn get_json(
    client: &reqwest::Client,
    url: String,
    secret: &str,
) -> Result<Value, String> {
    let mut request = client.get(url);
    if !secret.is_empty() {
        request = request.bearer_auth(secret);
    }
    let response = request
        .send()
        .await
        .map_err(|_| "FIclash controller unreachable".to_string())?;
    if !response.status().is_success() {
        return Err(format!("FIclash controller returned {}", response.status()));
    }
    response
        .json::<Value>()
        .await
        .map_err(|_| "FIclash controller returned invalid JSON".to_string())
}

/// The selected node of the main proxy group and its last measured delay.
/// mihomo groups carry `now`; leaf nodes carry `history` with `delay`.
fn selected_node(proxies: &Value) -> (Option<String>, Option<i64>) {
    let Some(map) = proxies.get("proxies").and_then(Value::as_object) else {
        return (None, None);
    };
    // Prefer the group the user actually routes through.
    let group = ["Proxy", "GLOBAL", "🚀 节点选择"]
        .iter()
        .find_map(|name| map.get(*name))
        .or_else(|| {
            map.values()
                .find(|entry| entry.get("now").and_then(Value::as_str).is_some())
        });
    let Some(node) = group
        .and_then(|entry| entry.get("now"))
        .and_then(Value::as_str)
    else {
        return (None, None);
    };
    let delay = map
        .get(node)
        .and_then(|entry| entry.get("history"))
        .and_then(Value::as_array)
        .and_then(|history| history.last())
        .and_then(|last| last.get("delay"))
        .and_then(Value::as_i64)
        .filter(|delay| *delay > 0);
    (Some(node.to_string()), delay)
}

async fn read_status(api_url: &str, secret: &str) -> FiclashStatus {
    let Ok(client) = client() else {
        return offline();
    };
    let base = base(api_url);
    let configs = match get_json(&client, format!("{base}/configs"), secret).await {
        Ok(value) => serde_json::from_value::<Configs>(value).unwrap_or(Configs {
            mode: String::new(),
        }),
        Err(_) => return offline(),
    };
    let (node, delay_ms) = match get_json(&client, format!("{base}/proxies"), secret).await {
        Ok(value) => selected_node(&value),
        Err(_) => (None, None),
    };
    FiclashStatus {
        online: true,
        mode: configs.mode,
        node,
        delay_ms,
    }
}

#[tauri::command]
pub async fn get_ficlash_status(api_url: String, secret: String) -> Result<FiclashStatus, String> {
    Ok(read_status(&api_url, &secret).await)
}

/// Switches mode, then reads it back so the card shows what mihomo accepted.
#[tauri::command]
pub async fn set_ficlash_mode(
    api_url: String,
    secret: String,
    mode: String,
) -> Result<FiclashStatus, String> {
    if !matches!(mode.as_str(), "rule" | "direct" | "global") {
        return Err("Unsupported FIclash mode.".to_string());
    }
    let client = client()?;
    let mut request = client
        .patch(format!("{}/configs", base(&api_url)))
        .json(&json!({ "mode": mode }));
    if !secret.is_empty() {
        request = request.bearer_auth(&secret);
    }
    let response = request
        .send()
        .await
        .map_err(|_| "FIclash controller unreachable".to_string())?;
    if !response.status().is_success() {
        return Err(format!("FIclash controller returned {}", response.status()));
    }
    Ok(read_status(&api_url, &secret).await)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base_normalizes() {
        assert_eq!(base(""), "http://127.0.0.1:9090");
        assert_eq!(base("127.0.0.1:9090/"), "http://127.0.0.1:9090");
        assert_eq!(base("https://example.com:9090"), "https://example.com:9090");
    }

    #[test]
    fn selected_node_reads_group_and_delay() {
        let proxies = json!({ "proxies": {
            "Proxy": { "now": "HK-01" },
            "HK-01": { "history": [{ "delay": 88 }, { "delay": 42 }] }
        }});
        assert_eq!(selected_node(&proxies), (Some("HK-01".to_string()), Some(42)));
    }

    #[test]
    fn selected_node_empty_when_missing() {
        assert_eq!(selected_node(&json!({})), (None, None));
    }
}
