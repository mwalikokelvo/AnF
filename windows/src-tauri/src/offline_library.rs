//! Offline library pack downloads (Kiwix/openZIM .zim files) into a folder
//! the user chooses — a USB stick included. Same discipline as
//! `model_download`: Rust streams the bytes (never the webview), Range
//! resume keeps a `.part` file, free space is checked before any byte
//! moves, and the finished file is renamed only after its SHA-256 matches
//! the publisher hash pinned in the catalogue. Pause is cancel-with-partial
//! -kept; Resume is calling download again.
//!
//! The webview names the pack, but every field is re-validated here: the
//! URL must be https on lb.download.kiwix.org ending in the exact file
//! name, redirects go only to public addresses (DNS-pinned), the file name
//! is a plain `.zim` basename, and size/hash must be sane.
use crate::model_download::policy::{accept_response, digest_matches, hex, is_public_ip, is_redirect, plan_resume, ResumePlan};
use reqwest::Url;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};

const EVENT: &str = "offline-library-download";
const CANCELLED: &str = "Paused. What arrived is kept; Resume continues it.";
const RESTART: &str = "restart";
const MAX_PACK_BYTES: u64 = 320_000_000_000;

#[derive(Clone, Serialize)]
pub struct PackProgress {
    pub id: String,
    pub phase: &'static str,
    pub done: u64,
    pub total: u64,
    pub error: Option<String>,
    pub sha256: Option<String>,
}

#[derive(Default)]
pub struct PackDownloads(Mutex<HashMap<String, Arc<AtomicBool>>>);

struct Slot<'a> { map: &'a PackDownloads, id: String }
impl Drop for Slot<'_> {
    fn drop(&mut self) { self.map.0.lock().unwrap().remove(&self.id); }
}

/// A pack file name is a plain basename ending in .zim — no separators,
/// no traversal, nothing that could escape the chosen folder.
pub fn safe_pack_file(file: &str) -> bool {
    !file.is_empty()
        && file.len() <= 160
        && file.ends_with(".zim")
        && !file.starts_with('.')
        && file.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_'))
}

pub fn validate_pack(file: &str, url: &str, size: u64, sha256: &str) -> Result<Url, String> {
    if !safe_pack_file(file) {
        return Err("That pack file name is not allowed.".into());
    }
    if size == 0 || size > MAX_PACK_BYTES {
        return Err("That pack size is not plausible; nothing was downloaded.".into());
    }
    if sha256.len() != 64 || !sha256.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("That pack has no valid publisher SHA-256; nothing was downloaded.".into());
    }
    let parsed = Url::parse(url).map_err(|_| "Bad pack address.".to_string())?;
    if parsed.scheme() != "https"
        || !parsed.username().is_empty()
        || parsed.password().is_some()
        || parsed.port().is_some_and(|p| p != 443)
        || parsed.host_str() != Some("lb.download.kiwix.org")
        || !parsed.path().ends_with(&format!("/{file}"))
    {
        return Err("Packs download only from lb.download.kiwix.org over https, under their catalogue file name.".into());
    }
    Ok(parsed)
}

fn validate_hop(url: &Url) -> Result<(), String> {
    if url.scheme() != "https"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.port().is_some_and(|p| p != 443)
    {
        return Err("Redirect refused: only plain https addresses are followed.".into());
    }
    let host = url.host_str().filter(|h| !h.is_empty()).ok_or("Redirect has no host.")?;
    if host.parse::<std::net::IpAddr>().is_ok() || host.starts_with('[') {
        return Err("Redirect refused: downloads by IP address are not allowed.".into());
    }
    Ok(())
}

async fn resolve_public(url: &Url) -> Result<Vec<SocketAddr>, String> {
    let host = url.host_str().ok_or("The address has no host.")?;
    let addrs: Vec<SocketAddr> = tokio::time::timeout(Duration::from_secs(10), tokio::net::lookup_host((host, 443u16)))
        .await
        .map_err(|_| "Website lookup timed out.".to_string())?
        .map_err(|_| "Could not find the Kiwix download host. Check your internet connection.".to_string())?
        .collect();
    if addrs.is_empty() || addrs.iter().any(|a| !is_public_ip(a.ip())) {
        return Err("The download host did not resolve to a public internet address, so nothing was downloaded.".into());
    }
    Ok(addrs)
}

async fn open_stream(first: &Url, offset: u64, size: u64) -> Result<(reqwest::Response, u64), String> {
    let mut current = first.clone();
    for hop in 0..=8 {
        validate_hop(&current)?;
        let addrs = resolve_public(&current).await?;
        let host = current.host_str().unwrap_or_default().trim_end_matches('.').to_string();
        let client = reqwest::Client::builder()
            .no_proxy()
            .https_only(true)
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(15))
            .user_agent("AnF offline library download")
            .resolve_to_addrs(&host, &addrs)
            .build()
            .map_err(|_| "Could not start the download.".to_string())?;
        let mut request = client.get(current.clone()).header("Accept-Encoding", "identity");
        if offset > 0 {
            request = request.header("Range", format!("bytes={offset}-"));
        }
        let response = request.send().await
            .map_err(|_| "Could not reach the Kiwix download host. Check your internet connection and tap Resume.".to_string())?;
        let status = response.status().as_u16();
        if is_redirect(status) {
            if hop == 8 {
                return Err("Too many redirects (more than 8).".into());
            }
            let location = response.headers().get(reqwest::header::LOCATION)
                .and_then(|v| v.to_str().ok())
                .ok_or("The server redirected without saying where.")?;
            current = current.join(location.trim()).map_err(|_| "The server sent an invalid redirect.".to_string())?;
            validate_hop(&current)?;
            continue;
        }
        if status == 416 && offset > 0 {
            return Err(RESTART.into());
        }
        let header = |name| response.headers().get(name).and_then(|v| v.to_str().ok());
        let start = accept_response(status, response.content_length(),
            header(reqwest::header::CONTENT_RANGE), header(reqwest::header::CONTENT_TYPE),
            offset, size)
            .map_err(|e| format!("{} (status {status})", e.replace("model file", "pack file").replace("model size", "pack size")))?;
        return Ok((response, start));
    }
    Err("Too many redirects (more than 8).".into())
}

fn sha256_file(path: &Path, cancel: &AtomicBool) -> Result<[u8; 32], String> {
    let mut file = std::fs::File::open(path).map_err(|e| format!("Could not read the file: {e}"))?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; 1 << 20];
    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err(CANCELLED.into());
        }
        let n = file.read(&mut buffer).map_err(|e| format!("Could not read the file: {e}"))?;
        if n == 0 { break; }
        hasher.update(&buffer[..n]);
    }
    Ok(hasher.finalize().into())
}

fn free_space(dir: &Path) -> u64 {
    sysinfo::Disks::new_with_refreshed_list().iter()
        .filter(|d| dir.starts_with(d.mount_point()))
        .max_by_key(|d| d.mount_point().as_os_str().len())
        .map(|d| d.available_space()).unwrap_or(0)
}

fn receipt_path(dir: &Path, file: &str) -> PathBuf {
    dir.join(format!("{file}.anf-receipt.json"))
}

fn write_receipt(dir: &Path, id: &str, file: &str, size: u64, sha256: &str) -> Result<(), String> {
    let t = crate::platform::local_time();
    let verified_at = format!("{:04}-{:02}-{:02} {:02}:{:02}:{:02}", t.year, t.month, t.day, t.hour, t.minute, t.second);
    let receipt = serde_json::json!({
        "packId": id, "file": file, "sizeBytes": size, "sha256": sha256,
        "publisherSha256": sha256,
        "verifiedAt": verified_at,
    });
    std::fs::write(receipt_path(dir, file), receipt.to_string() + "\n")
        .map_err(|e| format!("Download verified, but the receipt could not be written: {e}"))
}

#[derive(Serialize)]
pub struct PackStatus {
    pub state: &'static str, // ready | partial | absent
    pub partial_bytes: u64,
    pub receipt: Option<serde_json::Value>,
    pub free_bytes: u64,
}

fn folder(folder: &str) -> Result<PathBuf, String> {
    let dir = PathBuf::from(folder.trim());
    if !dir.is_absolute() {
        return Err("Choose a folder first (a full path, e.g. the USB stick).".into());
    }
    if !dir.is_dir() {
        return Err("That folder does not exist. Plug in the USB stick or pick another folder.".into());
    }
    Ok(dir)
}

#[tauri::command]
pub fn offline_library_folder_info(folder_path: String) -> Result<PackStatus, String> {
    let dir = folder(&folder_path)?;
    Ok(PackStatus { state: "absent", partial_bytes: 0, receipt: None, free_bytes: free_space(&dir) })
}

#[tauri::command]
pub fn offline_library_status(folder_path: String, file: String, size: u64) -> Result<PackStatus, String> {
    if !safe_pack_file(&file) {
        return Err("That pack file name is not allowed.".into());
    }
    let dir = folder(&folder_path)?;
    let final_len = std::fs::metadata(dir.join(&file)).map(|m| m.len()).ok();
    let partial = std::fs::metadata(dir.join(format!("{file}.part"))).map(|m| m.len()).unwrap_or(0);
    let receipt = std::fs::read_to_string(receipt_path(&dir, &file)).ok()
        .and_then(|s| serde_json::from_str(&s).ok());
    let state = if final_len == Some(size) && receipt.is_some() {
        "ready"
    } else if partial > 0 || final_len.is_some() {
        "partial"
    } else {
        "absent"
    };
    Ok(PackStatus { state, partial_bytes: partial, receipt, free_bytes: free_space(&dir) })
}

/// Re-hash the copy on disk (backup verify). Returns the recomputed hash;
/// the UI compares it with the receipt/publisher hash and says the verdict.
#[tauri::command]
pub async fn offline_library_verify(folder_path: String, file: String) -> Result<String, String> {
    if !safe_pack_file(&file) {
        return Err("That pack file name is not allowed.".into());
    }
    let dir = folder(&folder_path)?;
    let path = dir.join(&file);
    if !path.is_file() {
        return Err("That pack file is not in the chosen folder.".into());
    }
    let digest = tokio::task::spawn_blocking(move || sha256_file(&path, &AtomicBool::new(false)))
        .await.map_err(|_| "Verification stopped unexpectedly.".to_string())??;
    Ok(hex(&digest))
}

/// Write the gift-kit files under fixed names only (no path from the webview
/// beyond the folder itself).
#[tauri::command]
pub fn offline_library_write_kit(folder_path: String, manifest: String, readme: String, sha256sums: String) -> Result<Vec<String>, String> {
    let dir = folder(&folder_path)?;
    for (name, body) in [("anf-library-manifest.json", manifest), ("README-OFFLINE-LIBRARY.txt", readme), ("SHA256SUMS.txt", sha256sums)] {
        if body.len() > 1_000_000 {
            return Err("Kit file is implausibly large; nothing was written.".into());
        }
        std::fs::write(dir.join(name), body).map_err(|e| format!("Could not write {name}: {e}"))?;
    }
    Ok(vec!["anf-library-manifest.json".into(), "README-OFFLINE-LIBRARY.txt".into(), "SHA256SUMS.txt".into()])
}

#[tauri::command]
pub fn offline_library_download_cancel(id: String, downloads: State<'_, PackDownloads>) -> bool {
    match downloads.0.lock().unwrap().get(&id) {
        Some(flag) => { flag.store(true, Ordering::Relaxed); true }
        None => false,
    }
}

// Tauri command: each argument is a named field of the frontend
// invoke payload (plus injected AppHandle/State), so the signature
// is the IPC contract and cannot be grouped without changing it.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn offline_library_download(
    id: String, file: String, url: String, size: u64, sha256: String,
    folder_path: String, app: AppHandle, downloads: State<'_, PackDownloads>,
) -> Result<String, String> {
    let first = validate_pack(&file, &url, size, &sha256)?;
    let dir = folder(&folder_path)?;
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut active = downloads.0.lock().unwrap();
        if active.contains_key(&id) {
            return Err("This pack is already downloading.".into());
        }
        active.insert(id.clone(), cancel.clone());
    }
    let _slot = Slot { map: downloads.inner(), id: id.clone() };
    let send = |phase: &'static str, done: u64, error: Option<String>, sha: Option<String>| {
        let _ = app.emit(EVENT, PackProgress { id: id.clone(), phase, done, total: size, error, sha256: sha });
    };
    let pack = Pack { id: &id, file: &file, size, sha256: &sha256, dir: &dir };
    let result = download_pack(&pack, &first, &cancel, &send).await;
    match result {
        Ok(digest) => { send("ready", size, None, Some(digest.clone())); Ok(digest) }
        Err(e) if e == CANCELLED => { send("cancelled", 0, None, None); Err(e) }
        Err(e) => { send("failed", 0, Some(e.clone()), None); Err(e) }
    }
}

/// One catalogue pack being downloaded into a chosen folder.
struct Pack<'a> {
    id: &'a str,
    file: &'a str,
    size: u64,
    sha256: &'a str,
    dir: &'a Path,
}

async fn download_pack(
    pack: &Pack<'_>, first: &Url, cancel: &Arc<AtomicBool>,
    send: &(dyn Fn(&'static str, u64, Option<String>, Option<String>) + Send + Sync),
) -> Result<String, String> {
    let (id, file, size, sha256, dir) = (pack.id, pack.file, pack.size, pack.sha256, pack.dir);
    let final_path = dir.join(file);
    let part_path = dir.join(format!("{file}.part"));
    // Already there at full size: re-verify instead of re-downloading.
    // A same-size corrupt file fails the hash and is reported, not trusted.
    if std::fs::metadata(&final_path).map(|m| m.len()).ok() == Some(size) {
        send("verifying", size, None, None);
        let path = final_path.clone();
        let flag = cancel.clone();
        let digest = tokio::task::spawn_blocking(move || sha256_file(&path, &flag))
            .await.map_err(|_| "Verification stopped unexpectedly.".to_string())??;
        if !digest_matches(sha256, &digest) {
            return Err("The copy already in this folder does not match the publisher SHA-256. \
                        Delete it (or rename it) and tap Download again for a clean copy.".into());
        }
        write_receipt(dir, id, file, size, &hex(&digest))?;
        return Ok(hex(&digest));
    }
    // Space check before any byte moves, partial counted.
    let have = std::fs::metadata(&part_path).map(|m| m.len()).unwrap_or(0).min(size);
    let needed = size - have;
    let free = free_space(dir);
    if needed > 0 && free > 0 && free < needed + 64 * 1024 * 1024 {
        return Err(format!(
            "Not enough free space: this pack still needs {:.2} GB and the chosen disk has about {:.2} GB free. \
             Free some space or pick another folder, then tap Resume — what arrived is kept.",
            needed as f64 / 1e9, free as f64 / 1e9));
    }
    let mut retried = false;
    loop {
        let part_len = std::fs::metadata(&part_path).map(|m| m.len()).ok();
        let offset = match plan_resume(part_len, size) {
            ResumePlan::Resume(n) => n,
            ResumePlan::Fresh => 0,
            ResumePlan::Verify => size,
        };
        if offset == size {
            send("verifying", size, None, None);
            return finish(pack, &part_path, &final_path, cancel).await;
        }
        send("downloading", offset, None, None);
        let (mut response, start) = match open_stream(first, offset, size).await {
            Ok(v) => v,
            Err(e) if e == RESTART && !retried => {
                let _ = std::fs::remove_file(&part_path);
                retried = true;
                continue;
            }
            Err(e) => return Err(e),
        };
        let mut out = if start == 0 {
            std::fs::File::create(&part_path)
        } else {
            std::fs::OpenOptions::new().append(true).open(&part_path)
        }.map_err(|e| format!("Could not open the partial file in that folder: {e}"))?;
        let mut written = start;
        let mut last = Instant::now();
        loop {
            if cancel.load(Ordering::Relaxed) {
                return Err(CANCELLED.into());
            }
            let chunk = tokio::time::timeout(Duration::from_secs(60), response.chunk())
                .await
                .map_err(|_| "The download stalled. Tap Resume to continue.".to_string())?
                .map_err(|_| "The connection dropped. Tap Resume to continue.".to_string())?;
            let Some(chunk) = chunk else { break };
            written += chunk.len() as u64;
            if written > size {
                drop(out);
                let _ = std::fs::remove_file(&part_path);
                return Err("The server sent more data than the catalogue size. The partial file was deleted.".into());
            }
            out.write_all(&chunk).map_err(|e| {
                if file_size_over_fat32(size) {
                    format!("Could not write the pack file: {e}. If the stick is FAT32 it cannot hold files over 4 GB — format it as exFAT and Resume.")
                } else {
                    format!("Could not write the pack file (is the disk full?): {e}")
                }
            })?;
            if last.elapsed() >= Duration::from_millis(250) {
                send("downloading", written, None, None);
                last = Instant::now();
            }
        }
        out.sync_all().map_err(|e| format!("Could not save the pack file: {e}"))?;
        drop(out);
        if written != size {
            return Err("The download ended early. Tap Resume to continue.".into());
        }
        send("verifying", written, None, None);
        return finish(pack, &part_path, &final_path, cancel).await;
    }
}

fn file_size_over_fat32(size: u64) -> bool { size > 4_294_967_295 }

async fn finish(
    pack: &Pack<'_>, part_path: &Path, final_path: &Path, cancel: &Arc<AtomicBool>,
) -> Result<String, String> {
    let (id, file, size, sha256, dir) = (pack.id, pack.file, pack.size, pack.sha256, pack.dir);
    let path = part_path.to_path_buf();
    let flag = cancel.clone();
    let digest = tokio::task::spawn_blocking(move || sha256_file(&path, &flag))
        .await.map_err(|_| "Verification stopped unexpectedly.".to_string())??;
    if !digest_matches(sha256, &digest) {
        let _ = std::fs::remove_file(part_path);
        return Err("SHA-256 mismatch: the downloaded bytes do not match the publisher hash, \
                    so the partial file was deleted. Tap Download to try again.".into());
    }
    // Windows rename refuses to replace an existing file; the verified
    // partial wins over any wrong-size leftover with the final name.
    if final_path.exists() {
        let _ = std::fs::remove_file(final_path);
    }
    std::fs::rename(part_path, final_path)
        .map_err(|e| format!("Verified, but could not finish the file in that folder: {e}"))?;
    write_receipt(dir, id, file, size, &hex(&digest))?;
    Ok(hex(&digest))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pack_validation_is_strict() {
        let sha = "a".repeat(64);
        assert!(validate_pack("wikipedia_en_all_mini_2026-09.zim",
            "https://lb.download.kiwix.org/zim/wikipedia/wikipedia_en_all_mini_2026-09.zim",
            14_386_799_064, &sha).is_ok());
        for (file, url) in [
            ("../evil.zim", "https://lb.download.kiwix.org/zim/../evil.zim"),
            ("a/b.zim", "https://lb.download.kiwix.org/zim/a/b.zim"),
            ("pack.exe", "https://lb.download.kiwix.org/zim/pack.exe"),
            ("pack.zim", "http://lb.download.kiwix.org/zim/pack.zim"),
            ("pack.zim", "https://evil.example/zim/pack.zim"),
            ("pack.zim", "https://lb.download.kiwix.org/zim/other.zim"),
            ("pack.zim", "https://lb.download.kiwix.org:8443/zim/pack.zim"),
        ] {
            assert!(validate_pack(file, url, 100, &sha).is_err(), "{file} {url}");
        }
        assert!(validate_pack("pack.zim", "https://lb.download.kiwix.org/zim/pack.zim", 0, &sha).is_err());
        assert!(validate_pack("pack.zim", "https://lb.download.kiwix.org/zim/pack.zim", 100, "xyz").is_err());
        assert!(!safe_pack_file(".hidden.zim"));
        assert!(safe_pack_file("cd3wdproject.org_en_all_2026-11.zim"));
    }
}
