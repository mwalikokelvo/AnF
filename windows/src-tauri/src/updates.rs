//! Updates: the app asks GitHub's public releases list on launch and every 6 hours and pops
//! the update screen up by itself (user, Dec 22, 2026); a failed check is silent. Downloading
//! exactly this machine's file and verifying it is a separate tap, and opening the verified
//! installer is a third explicit tap. Nothing is downloaded silently, and nothing is ever run
//! or installed for the user. (The Windows installer is unsigned and must not be swapped in silently.)
//!
//! The shapes accepted here are the release contract in `docs/UPDATE-CONTRACT.md`, and a test below
//! reads `.github/workflows/release.yml` so the checker and the workflow cannot drift apart again.
//! They did once: the checker wanted `windows-v*` non-prereleases while the workflow has always
//! published plain `vX.Y.Z` prereleases, so it could never find a release.
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

const RELEASES: &str = "https://api.github.com/repos/mwalikokelvo/AnF/releases?per_page=100&page=";
// shortcut: looks at the newest 300 releases, newest first; raise it if test tags ever bury the real ones.
const MAX_PAGES: usize = 3;
const PAGE_SIZE: usize = 100;
const PAGE_PREFIX: &str = "https://github.com/mwalikokelvo/AnF/releases/";
const DOWNLOAD_PREFIX: &str = "https://github.com/mwalikokelvo/AnF/releases/download/";
// A page carries every asset of 100 releases now that the file for this machine is picked from it
// (25 releases already measured ~294 KB), so the old 1 MB cap would have become the next dead checker.
const MAX_BODY: usize = 4_000_000;

#[derive(Serialize, Debug, PartialEq, Clone)]
pub struct UpdateAsset { name: String, size: u64, digest: String, url: String }

#[derive(Serialize, Debug, PartialEq)]
pub struct UpdateInfo {
    current: String, latest: Option<String>, url: Option<String>, newer: bool, ahead: bool,
    platform: String, asset: Option<UpdateAsset>, previous_url: Option<String>,
    published_at: Option<String>, notes: Option<String>,
}

/// "0.1.21" -> (0, 1, 21). Anything else (prefixes, suffixes, extra parts, leading zeros) is not a
/// version we offer, so a tag can always be rebuilt exactly from the numbers it parsed to.
fn parse_version(v: &str) -> Option<(u64, u64, u64)> {
    let mut parts = v.split('.').map(|p| {
        if !p.is_empty() && (p == "0" || !p.starts_with('0')) && p.bytes().all(|c| c.is_ascii_digit()) { p.parse::<u64>().ok() } else { None }
    });
    let version = (parts.next()??, parts.next()??, parts.next()??);
    if parts.next().is_some() { None } else { Some(version) }
}

/// The contract tag: `vX.Y.Z`, or a preview of it, `vX.Y.Z-<suffix>` where one
/// suffix identifier is exactly `preview` (`v0.1.67-christmas-preview.2`).
/// `kevo-test-v*`, `windows-v*`, `-beta` and every other prefixed or suffixed
/// shape is not a release channel, whatever its numbers say. Whether a
/// same-base release is an update depends on the installed build identity
/// below: a preview install is offered the plain release of its base (and a
/// later preview of it), a plain install is never offered its own base again.
fn parse_tag(tag: &str) -> Option<((u64, u64, u64), Option<String>)> {
    let rest = tag.strip_prefix('v')?;
    let (core, suffix) = match rest.split_once('-') {
        Some((core, suffix)) => (core, Some(suffix)),
        None => (rest, None),
    };
    let version = parse_version(core)?;
    if let Some(suffix) = suffix {
        let ids: Vec<&str> = suffix.split(['.', '-']).collect();
        if ids.iter().any(|id| id.is_empty() || !id.bytes().all(|c| c.is_ascii_alphanumeric())) {
            return None;
        }
        if !ids.contains(&"preview") { return None; }
    }
    Some((version, suffix.map(str::to_string)))
}

/// Semver prerelease order between two suffixes of the same base version:
/// no suffix (the plain release) beats any preview, and
/// `christmas-preview` is older than `christmas-preview.2`.
fn cmp_suffix(a: Option<&str>, b: Option<&str>) -> std::cmp::Ordering {
    use std::cmp::Ordering;
    match (a, b) {
        (None, None) => Ordering::Equal,
        (None, Some(_)) => Ordering::Greater,
        (Some(_), None) => Ordering::Less,
        (Some(a), Some(b)) => {
            let (a, b): (Vec<&str>, Vec<&str>) = (a.split('.').collect(), b.split('.').collect());
            for i in 0..a.len().max(b.len()) {
                let (x, y) = match (a.get(i), b.get(i)) {
                    (None, Some(_)) => return Ordering::Less,
                    (Some(_), None) => return Ordering::Greater,
                    (Some(x), Some(y)) => (*x, *y),
                    (None, None) => unreachable!(),
                };
                if x == y { continue; }
                let (xn, yn) = (x.bytes().all(|c| c.is_ascii_digit()), y.bytes().all(|c| c.is_ascii_digit()));
                return match (xn, yn) {
                    (true, true) => { let (x, y) = (x.trim_start_matches('0'), y.trim_start_matches('0')); x.len().cmp(&y.len()).then_with(|| x.cmp(y)) }
                    (true, false) => Ordering::Less, // numeric sorts before alphanumeric
                    (false, true) => Ordering::Greater,
                    (false, false) => x.cmp(y),
                };
            }
            Ordering::Equal
        }
    }
}

fn version_text((a, b, c): (u64, u64, u64)) -> String { format!("{a}.{b}.{c}") }

/// What this install actually is, beyond the plain base version every build
/// reports. The release workflow stamps the full shipped identity into the
/// binary (`ANF_BUILD_IDENTITY`: `0.1.67` or `0.1.67-christmas-preview.2`)
/// and the first check persists it on this device, so a preview install is
/// offered the plain release of its base and a plain install is never
/// loop-nagged with its own base. Installs from before the stamp existed
/// are `Unknown`: they are offered the plain release of their base once by
/// the automatic check (a persisted marker stops the repeat; a manual check
/// always answers honestly), and never a same-base preview, which would be
/// a downgrade if they turned out to be plain already.
#[derive(Debug, PartialEq, Clone)]
struct Installed {
    base: (u64, u64, u64),
    /// None = unknown; Some(None) = plain release; Some(Some(s)) = preview.
    suffix: Option<Option<String>>,
}

impl Installed {
    fn text(&self) -> String {
        match &self.suffix {
            Some(Some(suffix)) => format!("{}-{suffix}", version_text(self.base)),
            _ => version_text(self.base),
        }
    }
}

/// A stamped or persisted identity counts only if it is a contract identity
/// of exactly this base version; anything else is ignored, never trusted.
fn parse_identity(text: &str, base: (u64, u64, u64)) -> Option<Installed> {
    let (version, suffix) = parse_tag(&format!("v{}", text.trim()))?;
    (version == base).then_some(Installed { base, suffix: Some(suffix) })
}

fn resolve_identity(stamp: Option<&str>, persisted: Option<&str>, base: (u64, u64, u64)) -> Installed {
    stamp.and_then(|s| parse_identity(s, base))
        .or_else(|| persisted.and_then(|s| parse_identity(s, base)))
        .unwrap_or(Installed { base, suffix: None })
}

fn platform_label(os: &str) -> String {
    match os { "windows" => "Windows".into(), "linux" => "Linux".into(), other => other.to_string() }
}

/// The one file this machine may be offered, by exact contract name — never a substring or glob guess,
/// so `-debug`, `-unsigned`, portable zips and other systems' files can never be auto-picked.
/// The release workflow builds Windows and Linux on x86_64 runners only; any other OS or
/// architecture gets the download page, honestly, rather than a guessed file.
fn asset_name(os: &str, arch: &str, version: &str) -> Option<String> {
    match (os, arch) {
        ("windows", "x86_64") => Some(format!("AnF-Windows-{version}-setup.exe")),
        ("linux", "x86_64") => Some(format!("AnF-Linux-{version}-x86_64.AppImage")),
        _ => None,
    }
}

/// GitHub's per-asset `sha256:<hex>` digest, strictly. Missing or malformed means page-only:
/// a file we cannot verify is a file we do not download.
fn parse_digest(digest: &Value) -> Option<String> {
    let hex = digest.as_str()?.strip_prefix("sha256:")?;
    if hex.len() == 64 && hex.bytes().all(|c| c.is_ascii_hexdigit()) { Some(hex.to_ascii_lowercase()) } else { None }
}

/// This machine's asset from a release, or None (page-only) if anything at all is off contract:
/// wrong OS/arch, missing file, not fully uploaded, empty, unusable digest, or a download address
/// that is not exactly this project's own address for that tag and file.
fn pick_asset(release: &Value, version: &str, tag: &str, os: &str, arch: &str) -> Option<UpdateAsset> {
    // The file is named for the base version; a preview's download address
    // carries the full preview tag (`.../download/v0.1.67-christmas-preview.2/AnF-...-0.1.67-...`).
    let name = asset_name(os, arch, version)?;
    let asset = release["assets"].as_array()?.iter().find(|a| a["name"].as_str() == Some(name.as_str()))?;
    if asset["state"].as_str() != Some("uploaded") { return None; }
    let size = asset["size"].as_u64().filter(|s| *s > 0)?;
    let digest = parse_digest(&asset["digest"])?;
    let url = format!("{DOWNLOAD_PREFIX}{tag}/{name}");
    if asset["browser_download_url"].as_str() != Some(url.as_str()) { return None; }
    Some(UpdateAsset { name, size, digest, url })
}

fn parse_list(body: &str) -> Result<Vec<Value>, String> {
    serde_json::from_str(body).map_err(|_| "GitHub sent an unexpected answer.".to_string())
}

/// The newest contract release among `releases`, compared with the installed
/// build identity. Drafts are never offered. A strict `vX.Y.Z` prerelease IS
/// AnF's release channel, because the workflow publishes `--prerelease` —
/// dropping that flag is the user's call, not this code's. A
/// `vX.Y.Z-...preview...` prerelease is offered the same way, labelled with
/// its full preview name; the plain release of a base always beats a preview
/// of it. `same_base_plain_offered` is the persisted once-marker for an
/// unknown-identity install: the automatic check passes it so the plain
/// release of its base pops once, not on every launch; a manual check (and
/// the download re-check) passes false and always answers honestly.
/// One contract release candidate: base version, preview suffix, page
/// address, and the release object itself.
type Candidate<'a> = ((u64, u64, u64), Option<String>, String, &'a Value);

fn pick_latest(releases: &[Value], installed: &Installed, os: &str, arch: &str,
               same_base_plain_offered: bool) -> UpdateInfo {
    let have = installed.base;
    let mut found: Vec<Candidate> = Vec::new();
    for r in releases {
        // Explicitly not a draft: a missing or mistyped field is off contract, not a release.
        if r["draft"] != false { continue; }
        let (Some(tag), Some(url)) = (r["tag_name"].as_str(), r["html_url"].as_str()) else { continue };
        let Some((version, suffix)) = parse_tag(tag) else { continue };
        // The page address must be this project's own release page for exactly this tag.
        if url != format!("{PAGE_PREFIX}tag/{tag}") { continue; }
        found.push((version, suffix, url.to_string(), r));
    }
    found.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| cmp_suffix(b.1.as_deref(), a.1.as_deref())));
    found.dedup_by(|a, b| a.0 == b.0 && a.1 == b.1);
    let base = UpdateInfo {
        current: installed.text(), latest: None, url: None, newer: false, ahead: false,
        platform: platform_label(os), asset: None, previous_url: None,
        published_at: None, notes: None,
    };
    let Some(((version, suffix, url, release), rest)) = found.split_first() else { return base };
    // Full identity order: base first, then plain beats preview of the same
    // base and a later preview beats an earlier one. An unknown-identity
    // install (pre-stamp) is offered the plain release of its own base —
    // once, per the marker — but never a same-base preview.
    use std::cmp::Ordering;
    let (newer, ahead) = match &installed.suffix {
        Some(have_suffix) => {
            let ord = version.cmp(&have)
                .then_with(|| cmp_suffix(suffix.as_deref(), have_suffix.as_deref()));
            (ord == Ordering::Greater, ord == Ordering::Less)
        }
        None => (
            *version > have
                || (*version == have && suffix.is_none() && !same_base_plain_offered),
            *version < have,
        ),
    };
    let latest = match suffix {
        Some(suffix) => format!("{}-{suffix}", version_text(*version)),
        None => version_text(*version),
    };
    UpdateInfo {
        latest: Some(latest.clone()),
        url: Some(url.clone()),
        newer,
        ahead,
        // A file is only ever offered for a genuinely newer version.
        asset: if newer { pick_asset(release, &version_text(*version), &format!("v{latest}"), os, arch) } else { None },
        // Keep-previous, honestly scoped: the release before the latest stays reachable, and
        // versioned installer names mean the prior file on disk is never overwritten. This is
        // not a promise that downgrading preserves data.
        previous_url: rest.first().map(|(_, _, u, _)| u.clone()),
        // For the popup: when it was released and what it says, as plain text.
        // Mistyped fields are simply absent, and notes are capped so a huge
        // release body cannot bloat the answer; the front end truncates again
        // and renders text only, never HTML.
        published_at: release["published_at"].as_str().filter(|s| s.len() <= 40).map(str::to_string),
        notes: release["body"].as_str().map(|s| s.chars().take(4000).collect()),
        ..base
    }
}

/// One page of releases, read in chunks so an oversized answer is dropped instead of buffered.
async fn fetch_page(client: &reqwest::Client, page: usize) -> Result<String, String> {
    let mut response = client.get(format!("{RELEASES}{page}")).header("User-Agent", "AnF update check").header("Accept", "application/vnd.github+json")
        .send().await.map_err(|_| "GitHub could not be reached. Check your connection and try again.".to_string())?;
    if !response.status().is_success() { return Err(format!("GitHub answered {}. Try again later.", response.status())); }
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "The update check was interrupted.".to_string())? {
        if body.len() + chunk.len() > MAX_BODY { return Err("GitHub's answer was larger than expected, so it was ignored.".into()); }
        body.extend_from_slice(&chunk);
    }
    Ok(String::from_utf8_lossy(&body).into_owned())
}

async fn fetch_releases() -> Result<Vec<Value>, String> {
    let client = reqwest::Client::builder().timeout(std::time::Duration::from_secs(20)).redirect(reqwest::redirect::Policy::none())
        .build().map_err(|e| e.to_string())?;
    let mut seen = Vec::new();
    for page in 1..=MAX_PAGES {
        let list = parse_list(&fetch_page(&client, page).await?)?;
        let full = list.len() >= PAGE_SIZE;
        seen.extend(list);
        // Every page there is (up to the cap): stopping at the first hit could miss the real
        // latest or the previous release if test tags ever fill a page. One manual tap, not polling.
        if !full { break; }
    }
    Ok(seen)
}

const IDENTITY_FILE: &str = "build-identity.txt";
const OFFERED_FILE: &str = "update-offered.txt";

fn read_small(dir: &Path, name: &str) -> Option<String> {
    std::fs::read_to_string(dir.join(name)).ok()
        .filter(|s| s.len() <= 128).map(|s| s.trim().to_string())
}

fn write_small(dir: &Path, name: &str, text: &str) {
    // Best effort: a failed write only means the offer may repeat, where the
    // popup's own snooze/skip still governs; it never blocks the check.
    let _ = std::fs::create_dir_all(dir);
    let _ = std::fs::write(dir.join(name), text);
}

/// The check with identity persistence, split from the network and the real
/// stamp/dirs so tests can drive it. `auto` is the launch/6-hour popup
/// check: only it honours (and writes) the offered-once marker for an
/// unknown-identity install. A manual check and the download re-check pass
/// false and always see the honest offer.
fn check_in(releases: &[Value], auto: bool, dir: &Path, stamp: Option<&str>,
            base_text: &str, os: &str, arch: &str) -> Result<UpdateInfo, String> {
    let base = parse_version(base_text).ok_or("This app's version number is not recognised.")?;
    let persisted = read_small(dir, IDENTITY_FILE);
    let installed = resolve_identity(stamp, persisted.as_deref(), base);
    if stamp.and_then(|s| parse_identity(s, base)).is_some()
        && persisted.as_deref() != Some(installed.text().as_str()) {
        write_small(dir, IDENTITY_FILE, &installed.text());
    }
    let offered = auto && installed.suffix.is_none()
        && read_small(dir, OFFERED_FILE).as_deref() == Some(base_text);
    let info = pick_latest(releases, &installed, os, arch, offered);
    if auto && installed.suffix.is_none() && info.newer
        && info.latest.as_deref() == Some(base_text) {
        write_small(dir, OFFERED_FILE, base_text);
    }
    Ok(info)
}

fn check(releases: &[Value], auto: bool) -> Result<UpdateInfo, String> {
    check_in(releases, auto, &crate::settings::local_dir(),
             option_env!("ANF_BUILD_IDENTITY"), env!("CARGO_PKG_VERSION"),
             std::env::consts::OS, std::env::consts::ARCH)
}

#[tauri::command]
pub async fn update_check(auto: Option<bool>) -> Result<UpdateInfo, String> {
    check(&fetch_releases().await?, auto.unwrap_or(false))
}

// ---- The download, only on its own explicit tap ----

fn hex(bytes: &[u8]) -> String { bytes.iter().map(|b| format!("{b:02x}")).collect() }

/// A full disk is said plainly, not as an OS error number. The codes are not shared between
/// systems (28 on Windows is a printer error), so each system only ever sees its own.
fn write_error(e: &std::io::Error) -> String {
    #[cfg(windows)]
    let disk_full = matches!(e.raw_os_error(), Some(39) | Some(112)); // ERROR_HANDLE_DISK_FULL, ERROR_DISK_FULL
    #[cfg(not(windows))]
    let disk_full = e.raw_os_error() == Some(28); // ENOSPC
    if disk_full {
        "There is not enough free space in your Downloads folder for this file. Free some space, then tap Download again — what arrived is kept and resumes.".into()
    } else {
        format!("The download could not be saved: {e}")
    }
}

/// Streams into a versioned `.part` file under a hard cap at the asset's exact size, hashing as it
/// goes (user, Dec 28, 2026: one tap downloads in-app, with progress, pause and resume). The final
/// name is only ever created by hard-linking a `.part` whose size and SHA-256 both match. A paused
/// or interrupted download keeps its `.part` and resumes with a Range request; the resumed bytes are
/// re-hashed from disk first and the whole file must still match the release SHA-256, so a leftover
/// partial is never trusted — only ever verified. Oversize or hash mismatch deletes the `.part`.
struct VerifiedDownload {
    file: Option<std::fs::File>, part: PathBuf, target: PathBuf,
    size: u64, digest: String, written: u64, hasher: Sha256,
}

impl VerifiedDownload {
    fn begin(dir: &Path, asset: &UpdateAsset) -> Result<Self, String> {
        let target = dir.join(&asset.name);
        // Never overwrite an installer that is already there, this version's or any other.
        if target.exists() {
            return Err(format!("{} is already in your Downloads folder, so it was not overwritten. If it is not the verified file, move or delete it yourself and tap Download again.", asset.name));
        }
        let part = dir.join(format!("{}.part", asset.name));
        // Resume: a `.part` no larger than the asset is re-hashed from disk and
        // appended to; anything larger cannot be this file and starts over.
        let existing = std::fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
        if existing > asset.size { let _ = std::fs::remove_file(&part); }
        let mut hasher = Sha256::new();
        let mut written = 0u64;
        if existing > 0 && existing <= asset.size {
            let mut old = std::fs::File::open(&part).map_err(|e| write_error(&e))?;
            let mut buffer = [0u8; 64 * 1024];
            loop {
                let n = old.read(&mut buffer).map_err(|e| write_error(&e))?;
                if n == 0 { break; }
                written += n as u64;
                if written > asset.size { break; }
                hasher.update(&buffer[..n]);
            }
            if written != existing { // shrank or grew while hashing: start clean
                let _ = std::fs::remove_file(&part);
                hasher = Sha256::new();
                written = 0;
            }
        }
        let file = std::fs::OpenOptions::new().create(true).append(true).open(&part).map_err(|e| write_error(&e))?;
        Ok(Self { file: Some(file), part, target, size: asset.size, digest: asset.digest.clone(), written, hasher })
    }

    fn discard(&mut self) { self.file = None; let _ = std::fs::remove_file(&self.part); }

    /// Pause/interruption: close the file, keep the `.part` for resume.
    fn keep_partial(&mut self) { self.file = None; }

    /// The server ignored our Range request and is sending from byte 0:
    /// truncate and hash from scratch rather than appending a second copy.
    fn restart(&mut self) -> Result<(), String> {
        self.file = None;
        let file = std::fs::File::create(&self.part).map_err(|e| write_error(&e))?;
        self.file = Some(file);
        self.written = 0;
        self.hasher = Sha256::new();
        Ok(())
    }

    fn write_chunk(&mut self, chunk: &[u8]) -> Result<(), String> {
        if self.written + chunk.len() as u64 > self.size {
            self.discard();
            return Err("GitHub sent more than the release says this file is, so the download was stopped and deleted.".into());
        }
        if let Err(e) = self.file.as_mut().expect("open until finish").write_all(chunk) {
            // Keep the partial: after freeing space the same tap resumes it.
            let message = write_error(&e);
            self.keep_partial();
            return Err(message);
        }
        self.hasher.update(chunk);
        self.written += chunk.len() as u64;
        Ok(())
    }

    fn finish(mut self) -> Result<PathBuf, String> {
        self.file = None; // close before hashing is judged and the file is placed
        if self.written != self.size || hex(&self.hasher.clone().finalize()) != self.digest {
            let _ = std::fs::remove_file(&self.part);
            return Err("The downloaded file did not match the release's SHA-256, so it was deleted and nothing was offered to open. Check your connection and try again.".into());
        }
        // Hard-link, never rename: a Unix rename silently replaces a target that appeared
        // while downloading (and an exists() check first would still leave a race between
        // the check and the rename). Linking fails with AlreadyExists instead, atomically,
        // on both systems; the `.part` name is then dropped, leaving the one verified file.
        match std::fs::hard_link(&self.part, &self.target) {
            Ok(()) => { let _ = std::fs::remove_file(&self.part); Ok(self.target.clone()) }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                let _ = std::fs::remove_file(&self.part);
                Err("That installer appeared in your Downloads folder while downloading, so it was not overwritten.".into())
            }
            Err(e) => { let _ = std::fs::remove_file(&self.part); Err(write_error(&e)) }
        }
    }
}

/// Whether the file at `path` is, right now, exactly `size` bytes hashing to `digest`.
/// Missing, unreadable, grown, shrunk or changed all answer no.
fn file_matches(path: &Path, size: u64, digest: &str) -> bool {
    let Ok(mut file) = std::fs::File::open(path) else { return false };
    if file.metadata().map(|m| m.len()).ok() != Some(size) { return false; }
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 64 * 1024];
    let mut read: u64 = 0;
    loop {
        match file.read(&mut buffer) {
            Ok(0) => break,
            Ok(n) => {
                read += n as u64;
                if read > size { return false; } // grew while hashing
                hasher.update(&buffer[..n]);
            }
            Err(_) => return false,
        }
    }
    read == size && hex(&hasher.finalize()) == digest
}

/// An installer already in Downloads is only offered if it hashes to exactly this release's file.
fn already_verified(dir: &Path, asset: &UpdateAsset) -> Option<PathBuf> {
    let target = dir.join(&asset.name);
    if file_matches(&target, asset.size, &asset.digest) { Some(target) } else { None }
}

/// GitHub serves release files by redirecting to its own asset storage, so the download follows
/// redirects — but only https, only to github.com or *.githubusercontent.com, and only a few.
fn redirect_allowed(url: &reqwest::Url) -> bool {
    url.scheme() == "https" && url.host_str().is_some_and(|h| h == "github.com" || h.ends_with(".githubusercontent.com"))
}

/// The verified file from this run — path, exact size and SHA-256 together — and only that
/// file, is what "Open installer" may open. The front end never hands this code a path to run,
/// and a remembered path alone is never trusted: Downloads is writable by anything, so the
/// bytes are re-hashed immediately before opening (see `checked_verified`).
static VERIFIED: std::sync::Mutex<Option<(PathBuf, u64, String)>> = std::sync::Mutex::new(None);

fn remember_verified(path: &Path, asset: &UpdateAsset) {
    // An AppImage has to be executable before the user can open it; the hash already matched.
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if path.extension().is_some_and(|e| e == "AppImage") {
            let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755));
        }
    }
    if let Ok(mut slot) = VERIFIED.lock() { *slot = Some((path.to_path_buf(), asset.size, asset.digest.clone())); }
}

/// The remembered installer, only if the file on disk still hashes to exactly what was
/// verified. Anything else — swapped, edited, truncated, gone — fails closed in plain words
/// and opens nothing. The re-hash runs immediately before the file is handed to the system
/// opener; no lock can be held across that opener, so this closes the verify-to-open gap to
/// the moment of the tap rather than the whole time the panel sat open.
fn checked_verified(slot: Option<(PathBuf, u64, String)>) -> Result<PathBuf, String> {
    let (path, size, digest) = slot
        .ok_or("There is no verified installer from this session to open. Check for updates and download it first.")?;
    if file_matches(&path, size, &digest) {
        Ok(path)
    } else {
        Err("The installer in your Downloads folder is no longer the file that was verified, so AnF will not open it. Delete it yourself, then check for updates and download it again.".into())
    }
}

/// Second explicit tap. The front end says which file, size and digest the user saw and agreed to;
/// the release list is asked again here and the download happens only if the contract pick is still
/// exactly that file, so no address, size or hash is ever taken on the front end's word.
/// Set by `update_download_cancel` (the Pause button); checked between chunks.
static UPDATE_CANCEL: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
/// One update download at a time: panel and popup must not append to the same `.part`.
static UPDATE_RUNNING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
const UPDATE_EVENT: &str = "update-download";
const PAUSED: &str = "Download paused. What arrived is kept — tap Resume to continue where it stopped.";

#[tauri::command]
pub fn update_download_cancel() -> bool {
    UPDATE_CANCEL.store(true, std::sync::atomic::Ordering::Relaxed);
    true
}

/// Free bytes on the volume holding `dir`, 0 when unmeasured (never a refusal then).
fn free_space(dir: &Path) -> u64 {
    sysinfo::Disks::new_with_refreshed_list().iter()
        .filter(|d| dir.starts_with(d.mount_point()))
        .max_by_key(|d| d.mount_point().as_os_str().len())
        .map(|d| d.available_space()).unwrap_or(0)
}

/// Second explicit tap. The front end says which file, size and digest the user saw and agreed to;
/// the release list is asked again here and the download happens only if the contract pick is still
/// exactly that file, so no address, size or hash is ever taken on the front end's word. One tap
/// downloads in-app with progress (`update-download` events); Pause keeps the partial and the next
/// tap resumes it. Nothing opens a browser for this file.
#[tauri::command]
pub async fn update_download(app: tauri::AppHandle, name: String, size: u64, digest: String) -> Result<String, String> {
    use tauri::{Emitter, Manager};
    if UPDATE_RUNNING.swap(true, std::sync::atomic::Ordering::Relaxed) {
        return Err("An update download is already running in AnF.".into());
    }
    struct RunningGuard;
    impl Drop for RunningGuard {
        fn drop(&mut self) { UPDATE_RUNNING.store(false, std::sync::atomic::Ordering::Relaxed); }
    }
    let _guard = RunningGuard;
    UPDATE_CANCEL.store(false, std::sync::atomic::Ordering::Relaxed);
    let emit = |phase: &'static str, done: u64, total: u64| {
        let _ = app.emit(UPDATE_EVENT, serde_json::json!({"phase": phase, "done": done, "total": total}));
    };
    let info = check(&fetch_releases().await?, false)?;
    let asset = info.asset.filter(|a| a.name == name && a.size == size && a.digest == digest)
        .ok_or("The release changed since you checked. Tap Check for updates again so you see exactly what would be downloaded.")?;
    let dir = app.path().download_dir().map_err(|_| "The Downloads folder was not found.")?;
    if let Some(existing) = already_verified(&dir, &asset) {
        emit("ready", asset.size, asset.size);
        remember_verified(&existing, &asset);
        return Ok(existing.to_string_lossy().into_owned());
    }
    let mut download = VerifiedDownload::begin(&dir, &asset)?;
    let remaining = asset.size.saturating_sub(download.written);
    let free = free_space(&dir);
    if free > 0 && free < remaining + 64 * 1024 * 1024 {
        let kept = download.written;
        download.keep_partial();
        emit("failed", kept, asset.size);
        return Err(format!("Not enough free space: this update still needs {} MB and the Downloads folder's disk has about {} MB free. Free some space, then tap Resume.", remaining / 1_000_000, free / 1_000_000));
    }
    if download.written == asset.size {
        // A complete partial from an earlier tap: verify it, no network needed.
        emit("verifying", asset.size, asset.size);
        let path = download.finish()?;
        emit("ready", asset.size, asset.size);
        remember_verified(&path, &asset);
        return Ok(path.to_string_lossy().into_owned());
    }
    let client = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(20))
        // No total deadline a slow connection would always lose; a stalled one still gives up.
        .read_timeout(std::time::Duration::from_secs(60))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() > 5 { attempt.error("too many redirects") }
            else if redirect_allowed(attempt.url()) { attempt.follow() }
            else { attempt.error("redirect left GitHub") }
        }))
        .build().map_err(|e| e.to_string())?;
    let offset = download.written;
    emit("downloading", offset, asset.size);
    let mut request = client.get(&asset.url).header("User-Agent", "AnF update download");
    if offset > 0 { request = request.header(reqwest::header::RANGE, format!("bytes={offset}-")); }
    let mut response = match request.send().await {
        Ok(r) if r.status().is_success() => r,
        Ok(r) => { download.keep_partial(); emit("failed", offset, asset.size);
                   return Err(format!("GitHub answered {}. What arrived is kept; tap Resume to try again.", r.status())); }
        Err(_) => { download.keep_partial(); emit("failed", offset, asset.size);
                    return Err("GitHub could not be reached. What arrived is kept; check your connection and tap Resume.".into()); }
    };
    if offset > 0 && response.status() == reqwest::StatusCode::OK {
        download.restart()?; // Range ignored: this body starts at byte 0
    } else if offset > 0 {
        let range_ok = response.headers().get(reqwest::header::CONTENT_RANGE)
            .and_then(|v| v.to_str().ok())
            .is_some_and(|v| v.starts_with(&format!("bytes {offset}-")));
        if !range_ok {
            download.keep_partial();
            emit("failed", offset, asset.size);
            return Err("GitHub resumed from the wrong place, so nothing was appended. Tap Resume to retry.".into());
        }
    }
    let mut last = std::time::Instant::now();
    loop {
        if UPDATE_CANCEL.load(std::sync::atomic::Ordering::Relaxed) {
            let kept = download.written;
            download.keep_partial();
            emit("paused", kept, asset.size);
            return Err(PAUSED.into());
        }
        match response.chunk().await {
            Ok(Some(chunk)) => {
                download.write_chunk(&chunk)?;
                if last.elapsed() >= std::time::Duration::from_millis(250) {
                    emit("downloading", download.written, asset.size);
                    last = std::time::Instant::now();
                }
            }
            Ok(None) => break,
            Err(_) => { let kept = download.written; download.keep_partial(); emit("failed", kept, asset.size);
                        return Err("The download was interrupted. What arrived is kept — tap Resume to continue where it stopped.".into()); }
        }
    }
    emit("verifying", asset.size, asset.size);
    let path = download.finish()?;
    emit("ready", asset.size, asset.size);
    remember_verified(&path, &asset);
    Ok(path.to_string_lossy().into_owned())
}

/// Third explicit tap, and the only way anything downloaded here is ever run: the user opens the
/// installer they just had verified. The app never starts it by itself.
#[tauri::command]
pub fn update_open_installer() -> Result<(), String> {
    let path = checked_verified(VERIFIED.lock().ok().and_then(|slot| slot.clone()))?;
    crate::platform::open_url(&path.to_string_lossy())
        .map_err(|e| format!("The verified installer could not be opened ({e}). It is still in your Downloads folder: {}", path.display()))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn release(tag: &str, url: &str, extra: &str) -> String { format!(r#"{{"tag_name":"{tag}","html_url":"{url}"{extra}}}"#) }
    pub(super) fn list(items: &[String]) -> Vec<Value> { parse_list(&format!("[{}]", items.join(","))).unwrap() }
    fn page(tag: &str) -> String { format!("{PAGE_PREFIX}tag/{tag}") }
    const DIGEST: &str = "4717e0a619cd23483df343b7ff25fd80c9825b027a2c66be672ec99306128163";
    fn asset_json(name: &str, version: &str, extra: &str) -> String {
        format!(r#"{{"name":"{name}","size":99757037,"state":"uploaded","digest":"sha256:{DIGEST}","browser_download_url":"{DOWNLOAD_PREFIX}v{version}/{name}"{extra}}}"#)
    }
    /// The real v0.1.66 shape (read from the live API, Dec 17): plain tag, prerelease, debug APK and
    /// portable zip sitting beside the installer, per-asset digest and size.
    fn real_v0_1_66() -> String {
        let assets = [
            asset_json("AnF-Android-0.1.66-debug.apk", "0.1.66", ""),
            asset_json("AnF-Android-0.1.66.apk", "0.1.66", ""),
            asset_json("AnF-Windows-0.1.66-portable.zip", "0.1.66", ""),
            asset_json("AnF-Windows-0.1.66-setup.exe", "0.1.66", ""),
            asset_json("SHA256SUMS-Windows", "0.1.66", ""),
        ];
        release("v0.1.66", &page("v0.1.66"), &format!(r#","draft":false,"prerelease":true,"assets":[{}]"#, assets.join(",")))
    }
    fn future(version: &str, assets: &[String]) -> String {
        release(&format!("v{version}"), &page(&format!("v{version}")),
            &format!(r#","draft":false,"prerelease":true,"assets":[{}]"#, assets.join(",")))
    }
    fn all_assets(v: &str) -> Vec<String> {
        ["AnF-Windows-{v}-setup.exe", "AnF-Windows-{v}-portable.zip", "AnF-Linux-{v}-x86_64.AppImage",
         "AnF-Linux-{v}-amd64.deb", "AnF-Linux-{v}-x86_64.rpm", "AnF-Android-{v}.apk",
         "AnF-Android-{v}-debug.apk", "AnF-Android-{v}-unsigned.apk", "AnF-{v}-SHA256SUMS.txt"]
            .iter().map(|t| asset_json(&t.replace("{v}", v), v, "")).collect()
    }
    /// A stamped/persisted identity: plain (`0.1.67`) or preview
    /// (`0.1.67-christmas-preview.2`).
    fn known(text: &str) -> Installed {
        let (base, suffix) = parse_tag(&format!("v{text}")).unwrap();
        Installed { base, suffix: Some(suffix) }
    }
    fn unknown(base: &str) -> Installed {
        Installed { base: parse_version(base).unwrap(), suffix: None }
    }
    fn pick(releases: &[Value], current: &str, os: &str, arch: &str) -> UpdateInfo {
        pick_latest(releases, &known(current), os, arch, false)
    }

    #[test] fn versions_parse_strictly() {
        assert_eq!(parse_version("0.1.9"), Some((0, 1, 9)));
        assert_eq!(parse_tag("v0.1.66"), Some(((0, 1, 66), None)));
        assert_eq!(parse_tag("v0.1.67-christmas-preview.2"),
                   Some(((0, 1, 67), Some("christmas-preview.2".to_string()))));
        for bad in ["", "v1", "1.2", "1.2.3.4", "1.2.x", "1.2.3-beta", "v-1.2.3", "1..3", "0.01.2", "windows-v0.1.21", "v0.1.21 "] {
            assert_eq!(parse_version(bad), None, "{bad}");
        }
        for bad in ["0.1.66", "windows-v9.0.0", "kevo-test-v0.1.67", "anf-v0.1.20-downloads", "v0.1.66-beta",
                    "V0.1.66", "v0.1.67-preview..2", "v0.1.67-preview-", "v0.1.67-notpreview", "v0.1.67-preview_x"] {
            assert_eq!(parse_tag(bad), None, "{bad}");
        }
    }
    #[test] fn the_real_prerelease_channel_is_finally_seen() {
        // The shipped bug in one fixture: this exact release was invisible to the old checker.
        let info = pick(&list(&[real_v0_1_66()]), "0.1.65", "windows", "x86_64");
        assert!(info.newer && !info.ahead);
        assert_eq!(info.latest.as_deref(), Some("0.1.66"));
        let asset = info.asset.expect("the Windows installer");
        assert_eq!(asset.name, "AnF-Windows-0.1.66-setup.exe");
        assert_eq!((asset.size, asset.digest.as_str()), (99_757_037, DIGEST));
        // v0.1.66 really shipped no Linux file, so Linux gets the page, never the .exe.
        let linux = pick(&list(&[real_v0_1_66()]), "0.1.65", "linux", "x86_64");
        assert!(linux.newer && linux.asset.is_none() && linux.url.is_some() && linux.platform == "Linux");
    }
    #[test] fn ten_is_newer_than_nine_and_ahead_is_named() {
        let info = pick(&list(&[release("v0.1.10", &page("v0.1.10"), r#","draft":false,"prerelease":true"#)]), "0.1.9", "windows", "x86_64");
        assert!(info.newer);
        assert_eq!(info.latest.as_deref(), Some("0.1.10"));
        let same = pick(&list(&[real_v0_1_66()]), "0.1.66", "windows", "x86_64");
        assert!(!same.newer && !same.ahead && same.asset.is_none());
        let ahead = pick(&list(&[real_v0_1_66()]), "0.1.67", "windows", "x86_64");
        assert!(!ahead.newer && ahead.ahead && ahead.asset.is_none());
        assert_eq!(ahead.latest.as_deref(), Some("0.1.66"));
    }
    #[test] fn only_contract_releases_from_this_project_count() {
        let items = [
            release("v9.0.0", &page("v9.0.0"), r#","draft":true,"prerelease":true"#),
            release("kevo-test-v9.0.1", &page("kevo-test-v9.0.1"), r#","draft":false,"prerelease":true"#),
            release("windows-v9.0.2", &page("windows-v9.0.2"), r#","draft":false"#),
            release("v9.0.3", "https://evil.example/releases/tag/v9.0.3", r#","draft":false,"prerelease":true"#),
            release("v9.0.4", &format!("{}?next=https://evil.example", page("v9.0.4")), r#","draft":false,"prerelease":true"#),
            release("v9.0.5", &page("v0.1.66"), r#","draft":false,"prerelease":true"#), // tag and page disagree
            release("v9.0.6-beta", &page("v9.0.6-beta"), r#","draft":false,"prerelease":true"#),
            release("v9.0.9-beta", &page("v9.0.9-beta"), r#","draft":false,"prerelease":true"#), // non-preview suffix: never offered
            release("v9.0.7", &page("v9.0.7"), r#","prerelease":true"#), // no draft field at all
            release("v9.0.8", &page("v9.0.8"), r#","draft":"false","prerelease":true"#), // mistyped draft
            real_v0_1_66(),
            release("v0.1.65", &page("v0.1.65"), r#","draft":false,"prerelease":true"#),
        ];
        let info = pick(&list(&items), "0.1.64", "windows", "x86_64");
        assert_eq!(info.latest.as_deref(), Some("0.1.66"));
        assert_eq!(info.url, Some(page("v0.1.66")));
        assert_eq!(info.previous_url, Some(page("v0.1.65")));
    }
    #[test] fn each_machine_picks_exactly_its_own_file() {
        let releases = list(&[future("0.1.67", &all_assets("0.1.67"))]);
        let pick_os = |os, arch| pick(&releases, "0.1.66", os, arch).asset.map(|a| a.name);
        assert_eq!(pick_os("windows", "x86_64").as_deref(), Some("AnF-Windows-0.1.67-setup.exe"));
        assert_eq!(pick_os("linux", "x86_64").as_deref(), Some("AnF-Linux-0.1.67-x86_64.AppImage"));
        // Never debug/unsigned/portable/deb/rpm/APK, and never a guess for an unbuilt machine.
        for (os, arch) in [("windows", "aarch64"), ("linux", "aarch64"), ("macos", "x86_64"), ("android", "aarch64")] {
            assert_eq!(pick_os(os, arch), None, "{os}/{arch}");
        }
    }
    #[test] fn anything_off_contract_degrades_to_page_only() {
        let good = asset_json("AnF-Windows-0.1.67-setup.exe", "0.1.67", "");
        let cases = [
            good.replace(&format!(r#","digest":"sha256:{DIGEST}""#), ""),                 // no digest
            good.replace(DIGEST, "abc"),                                                    // malformed digest
            good.replace("sha256:", "sha1:"),                                               // wrong hash kind
            good.replace(r#""uploaded""#, r#""new""#),                                      // still uploading
            good.replace("99757037", "0"),                                                  // empty
            good.replace("github.com/mwalikokelvo", "evil.example/mwalikokelvo"),           // off-project address
            good.replace("/v0.1.67/", "/v0.1.66/"),                                         // another tag's file
            asset_json("AnF-Windows-0.1.67-setup.exe.exe", "0.1.67", ""),                   // near-miss name
        ];
        for case in cases {
            let info = pick(&list(&[future("0.1.67", &[case])]), "0.1.66", "windows", "x86_64");
            assert!(info.newer && info.asset.is_none() && info.url.is_some());
        }
    }
    #[test] fn the_release_workflow_still_publishes_this_contract() {
        // The test that was missing. If the workflow renames a tag or a file, this fails here,
        // in CI, instead of silently on the user's machine.
        let workflow = include_str!("../../../.github/workflows/release.yml");
        // Proper releases publish the plain vX.Y.Z tag below; a preview
        // suffix (v0.1.67-christmas-preview.2) publishes under its full tag
        // with base-version asset names and is offered, labelled preview,
        // to installs older than its base version (see the preview fixture).
        assert!(workflow.contains(r#"gh release create "$TAG""#), "publish no longer creates the checked tag");
        assert!(workflow.contains(r#"tag="v$wanted""#), "tag is no longer v<version>");
        assert!(workflow.contains(r#"base="${wanted%%-*}""#), "preview suffix no longer strips to the base version");
        assert!(workflow.contains("--prerelease"), "prerelease policy changed; update docs/UPDATE-CONTRACT.md and this checker together");
        // Every build job stamps the full shipped identity into the binary,
        // or preview installs go back to reporting only the plain base.
        assert_eq!(workflow.matches("ANF_BUILD_IDENTITY: ${{ needs.check.outputs.full }}").count(), 3,
                   "a build job no longer stamps the build identity");
        for (os, arch) in [("windows", "x86_64"), ("linux", "x86_64")] {
            let template = asset_name(os, arch, "$VERSION").unwrap();
            assert!(workflow.contains(&template), "workflow no longer publishes {template}");
        }
    }
    #[test] fn no_release_and_bad_answers_are_handled() {
        let none = pick(&[], "0.1.21", "linux", "x86_64");
        assert_eq!((none.latest, none.url, none.newer, none.ahead, none.asset), (None, None, false, false, None));
        assert!(parse_list("not json").is_err());
        assert!(parse_list(r#"{"message":"rate limited"}"#).is_err());
        assert!(check_in(&[], false, &temp_dir("garbage"), None, "garbage", "linux", "x86_64").is_err());
    }
    #[test] fn the_popup_gets_date_and_capped_plain_notes() {
        let body = "x".repeat(5000);
        let item = release("v0.1.67", &page("v0.1.67"),
            &format!(r#","draft":false,"prerelease":true,"published_at":"2026-12-22T10:00:00Z","body":"{body}""#));
        let info = pick(&list(&[item]), "0.1.66", "windows", "x86_64");
        assert_eq!(info.published_at.as_deref(), Some("2026-12-22T10:00:00Z"));
        assert_eq!(info.notes.map(|n| n.chars().count()), Some(4000));
        // Mistyped fields are absent, never a crash or a guessed date.
        let odd = release("v0.1.67", &page("v0.1.67"),
            r#","draft":false,"prerelease":true,"published_at":42,"body":["<b>hi</b>"]"#);
        let info = pick(&list(&[odd]), "0.1.66", "windows", "x86_64");
        assert_eq!((info.published_at, info.notes), (None, None));
    }
    #[test] fn the_preview_channel_is_seen_and_never_loops() {
        // The live shape, Dec 25 2026: the newest publishes are previews of
        // 0.1.67 with base-version asset names, over a plain v0.1.66. An
        // install older than 0.1.67 must be offered preview.2 (not the older
        // preview, not 0.1.66); a known plain 0.1.67 install must stay silent.
        let preview_assets = |full: &str| vec![
            asset_json("AnF-Windows-0.1.67-setup.exe", full, ""),
            asset_json("AnF-Android-0.1.67.apk", full, ""),
            asset_json("AnF-Linux-0.1.67-x86_64.AppImage", full, ""),
        ];
        let items = list(&[
            future("0.1.67-christmas-preview", &preview_assets("0.1.67-christmas-preview")),
            future("0.1.67-christmas-preview.2", &preview_assets("0.1.67-christmas-preview.2")),
            future("0.1.68-beta", &all_assets("0.1.68")),
            real_v0_1_66(),
        ]);
        let info = pick(&items, "0.1.66", "windows", "x86_64");
        assert!(info.newer && !info.ahead);
        assert_eq!(info.latest.as_deref(), Some("0.1.67-christmas-preview.2"));
        assert_eq!(info.url, Some(page("v0.1.67-christmas-preview.2")));
        let asset = info.asset.expect("the preview installer");
        assert_eq!(asset.name, "AnF-Windows-0.1.67-setup.exe");
        assert_eq!(asset.url,
            "https://github.com/mwalikokelvo/AnF/releases/download/v0.1.67-christmas-preview.2/AnF-Windows-0.1.67-setup.exe");
        let linux = pick(&items, "0.1.65", "linux", "x86_64");
        assert_eq!(linux.asset.map(|a| a.name).as_deref(), Some("AnF-Linux-0.1.67-x86_64.AppImage"));
        // Known plain install, same base: never offered its own base or a
        // preview of it; it is honestly ahead of that preview.
        let same = pick(&items, "0.1.67", "windows", "x86_64");
        assert!(!same.newer && same.ahead && same.asset.is_none());
        assert_eq!(same.latest.as_deref(), Some("0.1.67-christmas-preview.2"));
        // Newer local: ahead is named against the preview, never offered it.
        let ahead = pick(&items, "0.1.68", "windows", "x86_64");
        assert!(!ahead.newer && ahead.ahead && ahead.asset.is_none());
        // The plain release of the same base beats its previews.
        let plain = list(&[future("0.1.67", &all_assets("0.1.67")),
                           future("0.1.67-christmas-preview.2", &preview_assets("0.1.67-christmas-preview.2"))]);
        let info = pick(&plain, "0.1.66", "windows", "x86_64");
        assert_eq!(info.latest.as_deref(), Some("0.1.67"));
        // A preview of an older base never outranks a newer plain release.
        let older = list(&[future("0.1.65-preview", &preview_assets("0.1.65-preview")), real_v0_1_66()]);
        let info = pick(&older, "0.1.64", "windows", "x86_64");
        assert_eq!(info.latest.as_deref(), Some("0.1.66"));
    }
    #[test] fn a_preview_install_is_offered_the_plain_release_of_its_base() {
        // Review P2: preview.2 reports plain 0.1.67, so base-only comparison
        // never offered stable v0.1.67 — silently stuck. With the persisted
        // identity it is offered, with the plain tag's verified file.
        let plain = list(&[future("0.1.67", &all_assets("0.1.67"))]);
        let info = pick(&plain, "0.1.67-christmas-preview.2", "windows", "x86_64");
        assert!(info.newer && !info.ahead);
        assert_eq!(info.current, "0.1.67-christmas-preview.2");
        assert_eq!(info.latest.as_deref(), Some("0.1.67"));
        assert_eq!(info.asset.map(|a| a.url).as_deref(),
            Some("https://github.com/mwalikokelvo/AnF/releases/download/v0.1.67/AnF-Windows-0.1.67-setup.exe"));
        // A later preview of the same base is an update too; the same
        // preview is not, and an earlier one is behind.
        let later = list(&[future("0.1.67-christmas-preview.3",
            &[asset_json("AnF-Windows-0.1.67-setup.exe", "0.1.67-christmas-preview.3", "")])]);
        assert!(pick(&later, "0.1.67-christmas-preview.2", "windows", "x86_64").newer);
        assert!(!pick(&later, "0.1.67-christmas-preview.3", "windows", "x86_64").newer);
        let behind = pick(&later, "0.1.67", "windows", "x86_64");
        assert!(!behind.newer && behind.ahead && behind.asset.is_none(),
            "plain install is never offered a preview of its own base");
        // Plain install, plain same base: silent forever, no loop-nag.
        let same = pick(&plain, "0.1.67", "windows", "x86_64");
        assert!(!same.newer && !same.ahead && same.asset.is_none());
    }
    #[test] fn an_unknown_identity_install_is_offered_plain_once() {
        // Pre-stamp installs (the shipped preview.2 among them) cannot prove
        // preview vs plain: plain same-base is offered, the persisted marker
        // stops the automatic repeat, manual still answers, and a same-base
        // preview is never offered (it could be a downgrade).
        let plain = list(&[future("0.1.67", &all_assets("0.1.67"))]);
        let info = pick_latest(&plain, &unknown("0.1.67"), "windows", "x86_64", false);
        assert!(info.newer && info.asset.is_some());
        let again = pick_latest(&plain, &unknown("0.1.67"), "windows", "x86_64", true);
        assert!(!again.newer && again.asset.is_none());
        let preview_only = list(&[future("0.1.67-christmas-preview.3",
            &[asset_json("AnF-Windows-0.1.67-setup.exe", "0.1.67-christmas-preview.3", "")])]);
        let info = pick_latest(&preview_only, &unknown("0.1.67"), "windows", "x86_64", false);
        assert!(!info.newer && !info.ahead && info.asset.is_none());
    }
    #[test] fn identity_resolution_trusts_only_this_base() {
        let base = (0, 1, 67);
        assert_eq!(resolve_identity(Some("0.1.67-christmas-preview.2"), Some("0.1.67"), base).text(),
                   "0.1.67-christmas-preview.2", "stamp beats persisted");
        assert_eq!(resolve_identity(None, Some("0.1.67-christmas-preview.2"), base).text(),
                   "0.1.67-christmas-preview.2", "persisted survives an unstamped build");
        assert_eq!(resolve_identity(Some("0.1.68"), Some("0.1.67"), base).text(),
                   "0.1.67", "a stamp for another base is ignored");
        assert_eq!(resolve_identity(Some("garbage"), Some("0.1.67-beta"), base).suffix, None,
                   "off-contract identities are unknown, never trusted");
        assert_eq!(resolve_identity(None, None, base).suffix, None);
    }
    #[test] fn identity_and_offered_marker_persist_on_device() {
        let dir = temp_dir("identity");
        let plain = list(&[future("0.1.67", &all_assets("0.1.67"))]);
        // Stamped preview: offered plain, identity persisted.
        let info = check_in(&plain, true, &dir, Some("0.1.67-christmas-preview.2"),
                            "0.1.67", "windows", "x86_64").unwrap();
        assert!(info.newer);
        assert_eq!(read_small(&dir, IDENTITY_FILE).as_deref(), Some("0.1.67-christmas-preview.2"));
        // Unstamped build later: persisted identity still offers plain.
        let info = check_in(&plain, true, &dir, None, "0.1.67", "windows", "x86_64").unwrap();
        assert!(info.newer && info.current == "0.1.67-christmas-preview.2");
        // Stable installed (plain stamp): identity overwritten, silent.
        let info = check_in(&plain, true, &dir, Some("0.1.67"), "0.1.67", "windows", "x86_64").unwrap();
        assert!(!info.newer);
        assert_eq!(read_small(&dir, IDENTITY_FILE).as_deref(), Some("0.1.67"));
        // Unknown identity: automatic offer once, then marker; manual honest.
        let dir = temp_dir("offered-once");
        assert!(check_in(&plain, true, &dir, None, "0.1.67", "windows", "x86_64").unwrap().newer);
        assert!(!check_in(&plain, true, &dir, None, "0.1.67", "windows", "x86_64").unwrap().newer,
            "automatic check does not loop-nag");
        assert!(check_in(&plain, false, &dir, None, "0.1.67", "windows", "x86_64").unwrap().newer,
            "manual check still offers");
    }
    #[test] fn redirects_stay_on_github() {
        let ok = |u: &str| redirect_allowed(&reqwest::Url::parse(u).unwrap());
        assert!(ok("https://release-assets.githubusercontent.com/github-production-release-asset/1?jwt=x"));
        assert!(ok("https://github.com/mwalikokelvo/AnF/releases/download/v0.1.67/x"));
        for bad in ["http://release-assets.githubusercontent.com/x", "https://evil.example/x",
                    "https://githubusercontent.com.evil.example/x", "https://notgithubusercontent.com/x"] {
            assert!(!ok(bad), "{bad}");
        }
    }

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("anf-updates-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }
    fn tiny_asset(bytes: &[u8]) -> UpdateAsset {
        UpdateAsset { name: "AnF-Windows-0.1.67-setup.exe".into(), size: bytes.len() as u64,
                      digest: hex(&Sha256::digest(bytes)), url: format!("{DOWNLOAD_PREFIX}v0.1.67/AnF-Windows-0.1.67-setup.exe") }
    }
    #[test] fn a_correct_download_is_placed_into_place() {
        let dir = temp_dir("ok");
        let asset = tiny_asset(b"installer bytes");
        std::fs::write(dir.join("AnF-Windows-0.1.66-setup.exe"), b"the previous installer").unwrap();
        let mut d = VerifiedDownload::begin(&dir, &asset).unwrap();
        d.write_chunk(b"installer ").unwrap();
        d.write_chunk(b"bytes").unwrap();
        let path = d.finish().unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"installer bytes");
        assert!(!dir.join("AnF-Windows-0.1.67-setup.exe.part").exists());
        // Keep-previous: the prior versioned installer is untouched.
        assert_eq!(std::fs::read(dir.join("AnF-Windows-0.1.66-setup.exe")).unwrap(), b"the previous installer");
        assert_eq!(already_verified(&dir, &asset), Some(path));
    }
    #[test] fn wrong_hash_short_and_oversize_all_delete_the_part() {
        let dir = temp_dir("bad");
        let asset = tiny_asset(b"installer bytes");
        let mut d = VerifiedDownload::begin(&dir, &asset).unwrap();
        d.write_chunk(b"tampered! bytes").unwrap();
        assert!(d.finish().unwrap_err().contains("SHA-256"));
        let mut d = VerifiedDownload::begin(&dir, &asset).unwrap();
        d.write_chunk(b"short").unwrap();
        assert!(d.finish().is_err());
        let mut d = VerifiedDownload::begin(&dir, &asset).unwrap();
        assert!(d.write_chunk(b"installer bytes and then some").is_err());
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0, "nothing is left to open");
    }
    #[test] fn a_paused_partial_resumes_and_still_must_match_the_hash() {
        let dir = temp_dir("resume");
        let asset = tiny_asset(b"installer bytes");
        let mut d = VerifiedDownload::begin(&dir, &asset).unwrap();
        d.write_chunk(b"installer ").unwrap();
        d.keep_partial(); // Pause: the .part stays
        let mut d = VerifiedDownload::begin(&dir, &asset).unwrap();
        assert_eq!(d.written, 10, "resumed where it stopped, re-hashed from disk");
        d.write_chunk(b"bytes").unwrap();
        assert_eq!(std::fs::read(d.finish().unwrap()).unwrap(), b"installer bytes");
        // A tampered partial resumes too — and then fails the hash and is deleted.
        let dir = temp_dir("resume-bad");
        std::fs::write(dir.join(format!("{}.part", asset.name)), b"tampered! ").unwrap();
        let mut d = VerifiedDownload::begin(&dir, &asset).unwrap();
        d.write_chunk(b"bytes").unwrap();
        assert!(d.finish().unwrap_err().contains("SHA-256"));
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0);
        // An oversize partial cannot be this file: it restarts from zero.
        let dir = temp_dir("resume-over");
        std::fs::write(dir.join(format!("{}.part", asset.name)), b"installer bytes and more").unwrap();
        let d = VerifiedDownload::begin(&dir, &asset).unwrap();
        assert_eq!(d.written, 0);
    }
    #[test] fn an_existing_installer_is_never_overwritten() {
        let dir = temp_dir("exists");
        let asset = tiny_asset(b"installer bytes");
        std::fs::write(dir.join(&asset.name), b"someone else's file").unwrap();
        assert!(VerifiedDownload::begin(&dir, &asset).err().unwrap().contains("not overwritten"));
        assert_eq!(std::fs::read(dir.join(&asset.name)).unwrap(), b"someone else's file");
        assert_eq!(already_verified(&dir, &asset), None, "a same-named stranger is not offered");
    }
    #[test] fn an_installer_that_appears_while_downloading_is_not_overwritten() {
        // The Linux trap: rename would have silently replaced this file. Hard-linking refuses.
        let dir = temp_dir("appears");
        let asset = tiny_asset(b"installer bytes");
        let mut d = VerifiedDownload::begin(&dir, &asset).unwrap();
        d.write_chunk(b"installer bytes").unwrap();
        std::fs::write(dir.join(&asset.name), b"someone else's file, arrived mid-download").unwrap();
        assert!(d.finish().unwrap_err().contains("not overwritten"));
        assert_eq!(std::fs::read(dir.join(&asset.name)).unwrap(), b"someone else's file, arrived mid-download");
        assert!(!dir.join("AnF-Windows-0.1.67-setup.exe.part").exists(), "the .part is not left behind");
    }
    #[test] fn a_file_changed_after_verification_is_never_opened() {
        let dir = temp_dir("tampered");
        let asset = tiny_asset(b"installer bytes");
        let mut d = VerifiedDownload::begin(&dir, &asset).unwrap();
        d.write_chunk(b"installer bytes").unwrap();
        let path = d.finish().unwrap();
        let slot = || Some((path.clone(), asset.size, asset.digest.clone()));
        assert_eq!(checked_verified(slot()), Ok(path.clone()), "untouched, it may open");
        // Same size, different bytes: only the re-hash can tell, and it must refuse.
        std::fs::write(&path, b"tampered! bytes").unwrap();
        assert!(checked_verified(slot()).unwrap_err().contains("no longer the file that was verified"));
        std::fs::write(&path, b"installer bytes and more").unwrap();
        assert!(checked_verified(slot()).is_err(), "grown");
        std::fs::remove_file(&path).unwrap();
        assert!(checked_verified(slot()).is_err(), "gone");
        assert!(checked_verified(None).unwrap_err().contains("no verified installer"));
    }
    #[cfg(unix)]
    #[test] fn a_full_disk_is_said_plainly() {
        assert!(write_error(&std::io::Error::from_raw_os_error(28)).contains("not enough free space"));
        // 112 is a Windows code; on Unix it is not a full disk and must not be called one.
        assert!(!write_error(&std::io::Error::from_raw_os_error(112)).contains("not enough free space"));
    }
    #[cfg(windows)]
    #[test] fn a_full_disk_is_said_plainly() {
        for code in [39, 112] { // ERROR_HANDLE_DISK_FULL, ERROR_DISK_FULL
            assert!(write_error(&std::io::Error::from_raw_os_error(code)).contains("not enough free space"), "{code}");
        }
        // 28 is ENOSPC only on Unix; on Windows it is a printer error.
        assert!(!write_error(&std::io::Error::from_raw_os_error(28)).contains("not enough free space"));
    }
}
