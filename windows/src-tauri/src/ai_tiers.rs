//! Tier 2 cloud call. Endpoint, providers and privacy acknowledgement are
//! pinned native-side in the OS credential store (written from Settings);
//! callers cannot supply an endpoint, so the key can only ever go to the
//! user's own loopback FreeLLMAPI. Key never reaches the front end.
use serde::Deserialize;
use serde_json::{json, Value};
use crate::secrets;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TierConfig {
    cloud_enabled: bool,
    endpoint: String,
    providers: Vec<String>,
    acknowledged: Ack,
}
#[derive(Deserialize)]
struct Ack { #[serde(rename = "A")] a: bool, #[serde(rename = "B")] b: bool }

fn tier_of(provider: &str) -> Option<&'static str> {
    match provider {
        "groq" | "cerebras" | "openrouter" => Some("A"),
        "gemini" | "mistral" | "nvidia" => Some("B"),
        _ => None,
    }
}

fn validate(cfg: &TierConfig) -> Result<reqwest::Url, String> {
    let url = reqwest::Url::parse(cfg.endpoint.trim()).map_err(|_| "Invalid cloud endpoint.".to_string())?;
    let loopback = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
    if url.scheme() != "http" || !loopback || !url.username().is_empty()
        || url.password().is_some() || url.query().is_some() || url.fragment().is_some() {
        return Err("Cloud endpoint must be plain loopback http with no credentials.".into());
    }
    if cfg.providers.iter().any(|p| tier_of(p).is_none()) {
        return Err("Unknown cloud provider in config.".into());
    }
    Ok(url)
}

pub fn config_set(raw: String) -> Result<(), String> {
    let cfg: TierConfig = serde_json::from_str(&raw).map_err(|_| "Invalid tier config.".to_string())?;
    validate(&cfg)?;
    secrets::set("freellmapi-config", &raw)
}

pub async fn ask(provider: String, prompt: String, sensitivity: String) -> Result<String, String> {
    let raw = secrets::get("freellmapi-config").ok_or("Cloud tier not configured. Open Settings.")?;
    let cfg: TierConfig = serde_json::from_str(&raw).map_err(|_| "Stored tier config is invalid.".to_string())?;
    let base = validate(&cfg)?;
    if !cfg.cloud_enabled { return Err("Cloud tier is off.".into()); }
    let tier = tier_of(&provider).ok_or("Unknown cloud provider.")?;
    if !cfg.providers.contains(&provider) { return Err("Provider not configured.".into()); }
    if sensitivity == "private" && tier == "B" {
        return Err("Private requests never go to Tier B.".into());
    }
    if (tier == "A" && !cfg.acknowledged.a) || (tier == "B" && !cfg.acknowledged.b) {
        return Err("Privacy label not acknowledged for this tier.".into());
    }
    let key = secrets::get("freellmapi-key").ok_or("No cloud key saved. Open Settings.")?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .redirect(reqwest::redirect::Policy::none())
        .build().map_err(|e| e.to_string())?;
    let target = base.join("v1/chat/completions").map_err(|e| e.to_string())?;
    let response = client.post(target)
        .header("authorization", format!("Bearer {key}"))
        .json(&json!({"model": provider, "messages":[{"role":"user","content":prompt}]}))
        .send().await.map_err(|e| e.to_string().replace(&key, "[redacted]"))?;
    if !response.status().is_success() {
        return Err(format!("Cloud provider HTTP {}", response.status().as_u16()));
    }
    let bytes = response.bytes().await.map_err(|e| e.to_string().replace(&key, "[redacted]"))?;
    if bytes.len() > 1_000_000 { return Err("Cloud reply too large.".into()); }
    let data: Value = serde_json::from_slice(&bytes).map_err(|_| "Cloud reply was not JSON.".to_string())?;
    data["choices"][0]["message"]["content"].as_str().map(str::to_string)
        .filter(|t| !t.trim().is_empty()).ok_or_else(|| "Cloud provider returned an empty reply.".into())
}
