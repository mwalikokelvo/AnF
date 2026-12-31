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

/// The loopback server routes internally (its own Default/auto chain can
/// fail over across providers), so the requested provider is not proof of
/// who answered. FreeLLMAPI reports the actual route in X-Routed-Via.
/// Reject any answer routed to a different known provider than requested,
/// and reject private answers with no routing proof at all: presenting
/// either as the requested Tier A provider would be a false label, and a
/// server-side chain must never carry a private prompt into Tier B.
fn routed_via_check(requested: &str, sensitivity: &str, header: Option<&str>) -> Result<(), String> {
    let routed: Vec<&str> = header
        .unwrap_or("")
        .split(|c: char| !c.is_ascii_alphanumeric() && c != '-' && c != '_')
        .filter(|t| tier_of(&t.to_ascii_lowercase()).is_some())
        .collect();
    if let Some(other) = routed.iter().find(|t| !t.eq_ignore_ascii_case(requested)) {
        return Err(format!(
            "Cloud server routed this to {other}, not the requested {requested}; answer discarded. Pin the provider in your FreeLLMAPI chain — never let a Default/auto chain mix Tier A and Tier B."
        ));
    }
    if sensitivity == "private" && routed.is_empty() {
        return Err(
            "Cloud server gave no X-Routed-Via proof for a private request; answer discarded and answered locally."
                .into(),
        );
    }
    Ok(())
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
    let routed_via = response.headers().get("x-routed-via")
        .and_then(|v| v.to_str().ok()).map(str::to_string);
    routed_via_check(&provider, &sensitivity, routed_via.as_deref())?;
    let bytes = response.bytes().await.map_err(|e| e.to_string().replace(&key, "[redacted]"))?;
    if bytes.len() > 1_000_000 { return Err("Cloud reply too large.".into()); }
    let data: Value = serde_json::from_slice(&bytes).map_err(|_| "Cloud reply was not JSON.".to_string())?;
    data["choices"][0]["message"]["content"].as_str().map(str::to_string)
        .filter(|t| !t.trim().is_empty()).ok_or_else(|| "Cloud provider returned an empty reply.".into())
}

#[cfg(test)]
mod tests {
    use super::routed_via_check;

    #[test]
    fn matching_route_passes() {
        assert!(routed_via_check("groq", "private", Some("groq/llama-3.3-70b")).is_ok());
        assert!(routed_via_check("gemini", "public", Some("Gemini")).is_ok());
    }

    #[test]
    fn server_side_cross_tier_route_is_discarded() {
        // Requested Tier A, server Default chain failed over to Tier B.
        let err = routed_via_check("groq", "private", Some("gemini")).unwrap_err();
        assert!(err.contains("gemini") && err.contains("discarded"));
        assert!(routed_via_check("groq", "public", Some("mistral")).is_err());
    }

    #[test]
    fn private_without_routing_proof_is_discarded_public_is_not() {
        assert!(routed_via_check("groq", "private", None).is_err());
        assert!(routed_via_check("groq", "private", Some("unknown-model")).is_err());
        assert!(routed_via_check("gemini", "public", None).is_ok());
    }
}
