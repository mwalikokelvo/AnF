//! Tier 2 cloud call: key read from OS credential store here, never
//! sent to the front end. Endpoint loopback-http or https only.
use serde_json::{json, Value};
use crate::secrets;

pub async fn ask(endpoint: String, provider: String, prompt: String) -> Result<String, String> {
    let url = reqwest::Url::parse(endpoint.trim()).map_err(|_| "Invalid cloud endpoint.".to_string())?;
    let loopback = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
    if url.scheme() != "https" && !(url.scheme() == "http" && loopback) {
        return Err("Use HTTPS, or HTTP on localhost only.".into());
    }
    if !matches!(provider.as_str(), "groq"|"cerebras"|"openrouter"|"gemini"|"mistral"|"nvidia") {
        return Err("Unknown cloud provider.".into());
    }
    let key = secrets::get("freellmapi-key").ok_or("No cloud key saved. Open Settings.")?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30)).build().map_err(|e| e.to_string())?;
    let target = format!("{}/v1/chat/completions", endpoint.trim().trim_end_matches('/'));
    let response = client.post(target)
        .header("authorization", format!("Bearer {key}"))
        .json(&json!({"model": provider, "messages":[{"role":"user","content":prompt}]}))
        .send().await.map_err(|e| e.to_string().replace(&key, "[redacted]"))?;
    if !response.status().is_success() {
        return Err(format!("Cloud provider HTTP {}", response.status().as_u16()));
    }
    let data: Value = response.json().await.map_err(|e| e.to_string())?;
    data["choices"][0]["message"]["content"].as_str().map(str::to_string)
        .filter(|t| !t.is_empty()).ok_or_else(|| "Cloud provider returned an empty reply.".into())
}
