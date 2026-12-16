//! The user's reading feeds, stored native-side only.
//!
//! A user-added feed address can be a credential in itself (for example a
//! private read-later list feed), so the registry lives in the OS credential
//! store — one bounded entry per feed slot, because Windows Credential
//! Manager caps a single password at 2,560 UTF-16 bytes — and the webview
//! never reads it back: it
//! can add a feed, list names/ids, remove one, and ask for a feed's XML by
//! id. Fetching goes through `safe_fetch` (https, public hosts, capped).

use serde::{Deserialize, Serialize};

use crate::safe_fetch::{fetch::fetch, policy::Kind};
use crate::secrets;

/// Legacy single-entry registry key, read once for migration then cleared.
const LEGACY_KEY: &str = "reading-feeds";
const MAX_FEEDS: usize = 20;
const MAX_NAME_CHARS: usize = 80;
/// One feed's JSON must fit a Windows credential password (1,280 UTF-16
/// code units); keep a margin and refuse longer addresses plainly.
const MAX_STORED_CHARS: usize = 1_200;

fn slot_key(slot: usize) -> String {
    format!("reading-feed-{}", slot + 1)
}

#[derive(Clone, Serialize, Deserialize)]
struct StoredFeed {
    id: String,
    name: String,
    url: String,
}

/// What the webview may see: never the address.
#[derive(Serialize)]
pub struct FeedSummary {
    id: String,
    name: String,
}

fn load() -> Vec<StoredFeed> {
    let mut feeds: Vec<StoredFeed> = Vec::new();
    for slot in 0..MAX_FEEDS {
        if let Some(feed) = secrets::get(&slot_key(slot))
            .and_then(|raw| serde_json::from_str::<StoredFeed>(&raw).ok())
            .filter(|f| validate_feed_url(&f.url).is_ok())
        {
            if !feeds.iter().any(|f: &StoredFeed| f.url == feed.url) {
                feeds.push(feed);
            }
        }
    }
    // Migrate the legacy single-entry registry if it is still around.
    if let Some(raw) = secrets::get(LEGACY_KEY) {
        if let Ok(legacy) = serde_json::from_str::<Vec<StoredFeed>>(&raw) {
            for feed in legacy.into_iter().filter(|f| validate_feed_url(&f.url).is_ok()) {
                if feeds.len() < MAX_FEEDS && !feeds.iter().any(|f| f.url == feed.url) {
                    feeds.push(feed);
                }
            }
        }
    }
    feeds
}

fn save(feeds: &[StoredFeed]) -> Result<(), String> {
    for slot in 0..MAX_FEEDS {
        match feeds.get(slot) {
            Some(feed) => {
                let raw = serde_json::to_string(feed).map_err(|e| e.to_string())?;
                if raw.chars().count() > MAX_STORED_CHARS {
                    return Err("That feed address is too long to keep in the credential store.".to_string());
                }
                secrets::set(&slot_key(slot), &raw)?;
            }
            None => secrets::clear(&slot_key(slot))?,
        }
    }
    secrets::clear(LEGACY_KEY)
}

fn validate_feed_url(input: &str) -> Result<String, String> {
    let mut url = reqwest::Url::parse(input.trim())
        .map_err(|_| "That is not a feed address I can use. Paste the full https feed address.".to_string())?;
    crate::safe_fetch::fetch::validate_url(&url).map_err(|why| why.to_string())?;
    url.set_fragment(None);
    Ok(url.to_string())
}

fn clean_name(name: Option<String>, url: &str) -> String {
    let given = name.unwrap_or_default();
    let trimmed = given.trim();
    let fallback = reqwest::Url::parse(url)
        .ok()
        .and_then(|u| u.host_str().map(str::to_string))
        .unwrap_or_else(|| "Reading feed".to_string());
    let chosen = if trimmed.is_empty() { fallback.as_str() } else { trimmed };
    chosen.chars().take(MAX_NAME_CHARS).collect()
}

fn next_id(feeds: &[StoredFeed]) -> String {
    let max = feeds
        .iter()
        .filter_map(|f| f.id.strip_prefix("feed-").and_then(|n| n.parse::<u64>().ok()))
        .max()
        .unwrap_or(0);
    format!("feed-{}", max + 1)
}

/// Add (or rename) a feed in the registry. Pure over the vec so it is testable.
fn add_to(feeds: &mut Vec<StoredFeed>, name: Option<String>, url_input: &str) -> Result<FeedSummary, String> {
    let url = validate_feed_url(url_input)?;
    let name = clean_name(name, &url);
    if let Some(existing) = feeds.iter_mut().find(|f| f.url == url) {
        existing.name = name;
        return Ok(FeedSummary { id: existing.id.clone(), name: existing.name.clone() });
    }
    if feeds.len() >= MAX_FEEDS {
        return Err(format!("You already have {MAX_FEEDS} reading feeds. Remove one before adding another."));
    }
    let feed = StoredFeed { id: next_id(feeds), name, url };
    let stored = serde_json::to_string(&feed).map_err(|e| e.to_string())?;
    if stored.chars().count() > MAX_STORED_CHARS {
        return Err("That feed address is too long to keep in the credential store.".to_string());
    }
    let summary = FeedSummary { id: feed.id.clone(), name: feed.name.clone() };
    feeds.push(feed);
    Ok(summary)
}

/// Remove by id, exact address, or name (case-insensitive). True when removed.
fn remove_from(feeds: &mut Vec<StoredFeed>, target: &str) -> bool {
    let before = feeds.len();
    let wanted_url = validate_feed_url(target).ok();
    feeds.retain(|f| {
        f.id != target
            && Some(&f.url) != wanted_url.as_ref()
            && !f.name.eq_ignore_ascii_case(target.trim())
    });
    feeds.len() != before
}

#[tauri::command]
pub fn reading_feed_add(name: Option<String>, url: String) -> Result<FeedSummary, String> {
    let mut feeds = load();
    let summary = add_to(&mut feeds, name, &url)?;
    save(&feeds)?;
    Ok(summary)
}

#[tauri::command]
pub fn reading_feed_list() -> Vec<FeedSummary> {
    load().into_iter().map(|f| FeedSummary { id: f.id, name: f.name }).collect()
}

#[tauri::command]
pub fn reading_feed_remove(target: String) -> Result<bool, String> {
    let mut feeds = load();
    let removed = remove_from(&mut feeds, &target);
    if removed {
        save(&feeds)?;
    }
    Ok(removed)
}

/// Fetch one stored feed's XML by id. The address stays native; only the
/// feed body crosses to the webview.
#[tauri::command]
pub async fn reading_feed_fetch(id: String) -> Result<String, String> {
    let feed = load()
        .into_iter()
        .find(|f| f.id == id)
        .ok_or_else(|| "That reading feed is no longer saved.".to_string())?;
    let got = fetch(&feed.url, Kind::Feed).await?;
    Ok(String::from_utf8_lossy(&got.body).into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds_renames_and_removes_without_exposing_the_address() {
        let mut feeds = Vec::new();
        let added = add_to(&mut feeds, Some("Saved list".into()), "https://example.com/rss/SecretToken123").unwrap();
        assert_eq!(added.name, "Saved list");
        assert_eq!(added.id, "feed-1");
        // Same address renames instead of duplicating.
        let renamed = add_to(&mut feeds, Some("Mine".into()), "https://example.com/rss/SecretToken123").unwrap();
        assert_eq!(renamed.id, "feed-1");
        assert_eq!(feeds.len(), 1);
        assert!(remove_from(&mut feeds, "mine"));
        assert!(feeds.is_empty());
    }

    #[test]
    fn refuses_unsafe_addresses() {
        let mut feeds = Vec::new();
        for bad in [
            "http://example.com/feed",
            "https://user:pass@example.com/feed",
            "https://localhost/feed",
            "https://127.0.0.1/feed",
            "https://example.com:8443/feed",
            "not a url",
        ] {
            assert!(add_to(&mut feeds, None, bad).is_err(), "{bad}");
        }
        assert!(feeds.is_empty());
    }

    #[test]
    fn refuses_addresses_too_long_for_one_credential_entry() {
        let mut feeds = Vec::new();
        let long = format!("https://example.com/rss/{}", "a".repeat(1_300));
        assert!(add_to(&mut feeds, None, &long).is_err());
        assert!(feeds.is_empty());
    }

    #[test]
    fn ids_do_not_collide_after_removal() {
        let mut feeds = Vec::new();
        add_to(&mut feeds, None, "https://example.com/a.rss").unwrap();
        add_to(&mut feeds, None, "https://example.com/b.rss").unwrap();
        assert!(remove_from(&mut feeds, "feed-1"));
        let added = add_to(&mut feeds, None, "https://example.com/c.rss").unwrap();
        assert_eq!(added.id, "feed-3");
    }
}
