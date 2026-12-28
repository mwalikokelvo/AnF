// Dropped files are copied into %LOCALAPPDATA%\Coucou\inbox so the original is
// never touched and the copy survives the drag source going away.
// The inbox is swept of anything older than a week, as on macOS.

use std::path::{Path, PathBuf};
use std::io::Write;
use std::time::{Duration, SystemTime};

use serde::Serialize;

use crate::settings;

const KEEP_FOR: Duration = Duration::from_secs(7 * 24 * 60 * 60);

/// Upload gate, enforced in Rust behind every frontend accept-list: only the
/// types a real consumer reads (attachments, workspace sources, pill drop),
/// content that matches its extension, a size cap per kind, an inbox quota,
/// and a stored name that can never run. The display name travels separately
/// in `DroppedFile::name`; nothing downstream needs the original on disk.
pub(crate) const MAX_DOCUMENT: u64 = 50 * 1024 * 1024;
const MAX_AUDIO: u64 = 200 * 1024 * 1024;
const INBOX_QUOTA: u64 = 2 * 1024 * 1024 * 1024;
const TEXT_EXTS: &[&str] = &[
    "txt", "md", "markdown", "csv", "json", "log", "js", "ts", "tsx", "jsx", "py", "rs",
    "html", "css", "java", "c", "cpp", "h", "sql", "yaml", "yml",
];
const AUDIO_EXTS: &[&str] = &["mp3", "wav", "m4a", "m4b", "ogg", "opus", "flac", "aac", "webm"];

pub(crate) fn extension_of(name: &str) -> String {
    Path::new(name)
        .extension()
        .map(|e| e.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default()
}

/// Types the document reader may open. Audio and everything else stay out.
pub(crate) fn is_document_ext(ext: &str) -> bool {
    matches!(
        ext,
        "pdf" | "epub" | "docx" | "odt" | "png" | "jpg" | "jpeg" | "webp" | "mobi" | "azw3"
            | "azw" | "prc" | "rtf" | "fb2" | "cbz" | "djvu" | "zip" | "anfhtml"
    ) || TEXT_EXTS.contains(&ext)
        || AUDIO_EXTS.contains(&ext)
}

/// Magic-byte check on the first bytes. Text has no magic, so it must simply
/// not be a program or binary in disguise (no NUL, no MZ/ELF/Mach-O/ZIP).
pub(crate) fn content_matches(ext: &str, head: &[u8]) -> bool {
    let starts = |magic: &[u8]| head.starts_with(magic);
    match ext {
        // The header may sit a little way in; readers scan the first KB too.
        "pdf" => head.windows(5).any(|w| w == b"%PDF-"),
        "png" => starts(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]),
        "jpg" | "jpeg" => starts(&[0xff, 0xd8, 0xff]),
        "webp" => head.len() >= 12 && starts(b"RIFF") && &head[8..12] == b"WEBP",
        "epub" | "docx" | "odt" | "cbz" | "zip" => starts(b"PK\x03\x04"),
        "djvu" => head.len() >= 16 && starts(b"AT&TFORM")
            && matches!(&head[12..16], b"DJVU" | b"DJVM" | b"DJVI"),
        // PalmDB type/creator at offset 60; RTF and FB2 have text signatures.
        "mobi" | "azw3" | "azw" | "prc" => {
            head.len() >= 68 && matches!(&head[60..68], b"BOOKMOBI" | b"TEXtREAd")
        }
        "rtf" => head.windows(5).take(64).any(|w| w == b"{\\rtf"),
        "fb2" => {
            let text = String::from_utf8_lossy(head).to_ascii_lowercase();
            text.contains("<fictionbook") || starts(&[0xff, 0xfe]) || starts(&[0xfe, 0xff])
        }
        "mp3" => starts(b"ID3") || (head.len() > 1 && head[0] == 0xff && head[1] & 0xe0 == 0xe0),
        "wav" => head.len() >= 12 && starts(b"RIFF") && &head[8..12] == b"WAVE",
        "m4a" | "m4b" => head.len() >= 8 && &head[4..8] == b"ftyp",
        "ogg" | "opus" => starts(b"OggS"),
        "flac" => starts(b"fLaC"),
        "aac" => starts(b"ID3") || (head.len() > 1 && head[0] == 0xff && head[1] & 0xf6 == 0xf0),
        "webm" => starts(&[0x1a, 0x45, 0xdf, 0xa3]),
        _ if TEXT_EXTS.contains(&ext) || ext == "anfhtml" => {
            (starts(&[0xff, 0xfe]) || starts(&[0xfe, 0xff])
                || !head.contains(&0))
                && !starts(b"MZ")
                && !starts(&[0x7f, b'E', b'L', b'F'])
                && !starts(b"PK\x03\x04")
                && !starts(&[0xfe, 0xed, 0xfa, 0xce])
                && !starts(&[0xfe, 0xed, 0xfa, 0xcf])
                && !starts(&[0xca, 0xfe, 0xba, 0xbe])
        }
        _ => false,
    }
}

/// Validates one upload and returns the extension it is stored under. Code
/// and HTML become `.txt`: `.js`/`.py`/`.html` on disk are one double-click
/// from running, and every reader treats them as text anyway.
fn check_upload(ext: &str, head: &[u8], size: u64) -> Result<&'static str, String> {
    let audio = AUDIO_EXTS.contains(&ext);
    if !audio && !is_document_ext(ext) {
        return Err(
            "That file type can't be dropped. Books, documents, ZIP archives, images, code and audio can."
                .into(),
        );
    }
    let cap = if audio { MAX_AUDIO } else { MAX_DOCUMENT };
    if size > cap {
        return Err(format!(
            "That file is too big to drop ({} MB max).",
            cap / 1024 / 1024
        ));
    }
    if !content_matches(ext, head) {
        return Err("That file's contents don't match its type, so it wasn't taken.".into());
    }
    Ok(match ext {
        "pdf" => "pdf",
        "epub" => "epub",
        "docx" => "docx",
        "odt" => "odt",
        "cbz" => "cbz",
        "djvu" => "djvu",
        "zip" => "zip",
        "mobi" => "mobi",
        "azw3" => "azw3",
        "azw" => "azw",
        "prc" => "prc",
        "rtf" => "rtf",
        "fb2" => "fb2",
        "png" => "png",
        "jpg" => "jpg",
        "jpeg" => "jpeg",
        "webp" => "webp",
        // HTML is stored under an inert extension: a dropped page must
        // never run by double-click, but the reader still parses it.
        "html" | "htm" | "anfhtml" => "anfhtml",
        "md" | "markdown" => "md",
        "csv" => "csv",
        "json" => "json",
        "log" => "log",
        "mp3" => "mp3",
        "wav" => "wav",
        "m4a" => "m4a",
        "m4b" => "m4b",
        "ogg" => "ogg",
        "opus" => "opus",
        "flac" => "flac",
        "aac" => "aac",
        "webm" => "webm",
        _ => "txt",
    })
}

/// Readable but inert stored name: sanitised stem, random suffix, safe
/// extension. A neutralised type keeps its own in the stem (`app.js-….txt`).
fn stored_name(display: &str, ext: &str, stored_ext: &str) -> Result<String, String> {
    let stem = Path::new(display)
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    let mut clean: String = stem
        .chars()
        .map(|c| if c.is_alphanumeric() || matches!(c, ' ' | '-' | '_') { c } else { '_' })
        .take(60)
        .collect();
    clean = clean.trim().trim_end_matches(['.', ' ']).to_string();
    if clean.is_empty() {
        clean = "file".into();
    }
    if ext != stored_ext {
        clean = format!("{clean}.{ext}");
    }
    let random = crate::local_ai::random_key()?;
    Ok(format!("{clean}-{}.{stored_ext}", &random[..12]))
}

fn check_quota(dir: &Path, incoming: u64) -> Result<(), String> {
    let used: u64 = std::fs::read_dir(dir)
        .map(|entries| {
            entries
                .flatten()
                .filter_map(|e| e.metadata().ok())
                .filter(|m| m.is_file())
                .map(|m| m.len())
                .sum()
        })
        .unwrap_or(0);
    if used.saturating_add(incoming) > INBOX_QUOTA {
        return Err("The drop inbox is full. Old drops clear after a week.".into());
    }
    Ok(())
}

fn head_of(path: &Path) -> Result<Vec<u8>, String> {
    use std::io::Read;
    let mut head = Vec::with_capacity(1024);
    std::fs::File::open(path)
        .and_then(|f| f.take(1024).read_to_end(&mut head))
        .map_err(|e| format!("cannot read: {e}"))?;
    Ok(head)
}

/// Drops are data, never programs (Unix; Windows has no execute bit and the
/// stored extension is already inert).
fn make_inert(path: &Path) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
    }
    #[cfg(not(unix))]
    let _ = path;
}

/// Held while a fresh copy still carries the source's timestamp and while
/// sweeping, so a sweep for another drop never takes that copy for a week old.
static INBOX_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DroppedFile {
    pub name: String,
    pub path: String,
    pub size: u64,
}

pub fn inbox_dir() -> PathBuf {
    settings::local_dir().join("inbox")
}

pub fn ingest(source: &str) -> Result<DroppedFile, String> {
    let src = Path::new(source);
    let meta = std::fs::metadata(src).map_err(|e| format!("cannot read {source}: {e}"))?;
    if meta.is_dir() {
        return Err("Folders can't be dropped yet.".into());
    }

    let name = src
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "file".into());
    let ext = extension_of(&name);
    let stored_ext = check_upload(&ext, &head_of(src)?, meta.len())?;
    let dir = prepare_inbox()?;
    sweep(&dir);
    check_quota(&dir, meta.len())?;
    let dest = copy_into(&dir, src, &stored_name(&name, &ext, stored_ext)?)?;
    // The source could have changed between the check and the copy; what
    // landed is what must pass.
    let landed = std::fs::metadata(&dest).map(|m| m.len()).unwrap_or(u64::MAX);
    if let Err(err) = head_of(&dest).and_then(|head| check_upload(&ext, &head, landed)) {
        let _ = std::fs::remove_file(&dest);
        return Err(err);
    }
    make_inert(&dest);

    Ok(DroppedFile {
        name,
        path: dest.to_string_lossy().to_string(),
        size: landed,
    })
}

/// Copies `src` into `dir` under a fresh name and stamps the copy with now.
fn copy_into(dir: &Path, src: &Path, name: &str) -> Result<PathBuf, String> {
    let (dest, file) = reserve_dest(dir, name)?;
    drop(file);

    let _stamping = INBOX_LOCK.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    if let Err(err) = std::fs::copy(src, &dest) {
        let _ = std::fs::remove_file(&dest);
        return Err(format!("cannot copy: {err}"));
    }
    // CopyFileEx carries the source's timestamps across, so a file last edited
    // three years ago would arrive already older than the sweep window and be
    // deleted on the spot. The inbox ages from when *we* copied it.
    if let Ok(file) = std::fs::File::options().write(true).open(&dest) {
        let _ = file.set_modified(SystemTime::now());
    }
    Ok(dest)
}

/// A file handed over by its contents rather than its path — what WebView2 gives
/// the page for a browser drag and drop. Lands in the inbox like any other drop.
pub fn ingest_bytes(name: &str, bytes: &[u8]) -> Result<DroppedFile, String> {
    // Only the last component: a name must never steer the write elsewhere.
    let name = Path::new(name)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .filter(|n| !n.is_empty())
        .unwrap_or_else(|| "file".into());
    let device = name.split('.').next().unwrap_or("").trim_end().to_ascii_uppercase();
    let reserved = matches!(device.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (device.len() == 4 && (device.starts_with("COM") || device.starts_with("LPT"))
            && matches!(device.as_bytes()[3], b'1'..=b'9'));
    if name.contains([':', '\0', '<', '>', '|', '"', '?', '*']) || name.ends_with(['.', ' ']) || reserved {
        return Err("That file name is not supported on Windows.".into());
    }
    let ext = extension_of(&name);
    let stored_ext = check_upload(&ext, &bytes[..bytes.len().min(1024)], bytes.len() as u64)?;
    let dir = prepare_inbox()?;
    sweep(&dir);
    check_quota(&dir, bytes.len() as u64)?;
    let (dest, mut file) = reserve_dest(&dir, &stored_name(&name, &ext, stored_ext)?)?;
    if let Err(err) = file.write_all(bytes) {
        drop(file);
        let _ = std::fs::remove_file(&dest);
        return Err(format!("cannot save: {err}"));
    }
    drop(file);
    make_inert(&dest);

    Ok(DroppedFile {
        name,
        path: dest.to_string_lossy().to_string(),
        size: bytes.len() as u64,
    })
}

fn prepare_inbox() -> Result<PathBuf, String> {
    let dir = inbox_dir();
    crate::platform::ensure_private_dir(&settings::local_dir()).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// `name`, or `name (2)`, `name (3)`… — the inbox never overwrites.
fn reserve_dest(dir: &Path, name: &str) -> Result<(PathBuf, std::fs::File), String> {
    let as_path = Path::new(name);
    let stem = as_path.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
    let ext = as_path.extension().map(|s| format!(".{}", s.to_string_lossy())).unwrap_or_default();
    for i in 1..=10_000 {
        let dest = dir.join(if i == 1 { name.to_string() } else { format!("{stem} ({i}){ext}") });
        match std::fs::OpenOptions::new().write(true).create_new(true).open(&dest) {
            Ok(file) => return Ok((dest, file)),
            Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(err) => return Err(format!("cannot save: {err}")),
        }
    }
    Err("Too many files with that name in the inbox.".into())
}

/// Decodes the `encodeURIComponent` file name the page sends in a header.
pub fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Some(b) = std::str::from_utf8(&bytes[i + 1..i + 3]).ok()
                .and_then(|hex| u8::from_str_radix(hex, 16).ok()) {
                out.push(b);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Drops anything copied here more than a week ago. `ingest` stamps every copy
/// with the time it landed, so this really is the age of the copy and not the
/// age of whatever the user happened to drag in.
fn sweep(dir: &Path) {
    let _sweeping = INBOX_LOCK.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    let now = SystemTime::now();
    for entry in entries.flatten() {
        let Ok(meta) = entry.metadata() else { continue };
        let Ok(copied) = meta.modified() else { continue };
        if now.duration_since(copied).map(|age| age > KEEP_FOR).unwrap_or(false) {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_drop_names_without_panicking_on_bad_unicode() {
        assert_eq!(percent_decode("caf%C3%A9%20notes.txt"), "café notes.txt");
        assert_eq!(percent_decode("%é"), "%é");
        assert_eq!(percent_decode("%ZZ"), "%ZZ");
    }

    #[test]
    fn byte_drop_preserves_concurrent_files_and_rejects_device_names() {
        assert!(ingest_bytes("NUL.txt", b"x").is_err());
        assert!(ingest_bytes("note.txt:secret", b"x").is_err());
        let name = format!("concurrent-drop-{}.txt", std::process::id());
        let threads: Vec<_> = (0..12).map(|i| {
            let name = name.clone();
            std::thread::spawn(move || ingest_bytes(&name, &[b'a' + i]).unwrap())
        }).collect();
        let files: Vec<_> = threads.into_iter().map(|t| t.join().unwrap()).collect();
        let unique: std::collections::HashSet<_> = files.iter().map(|f| &f.path).collect();
        assert_eq!(unique.len(), 12);
        for (i, file) in files.iter().enumerate() {
            assert_eq!(std::fs::read(&file.path).unwrap(), vec![b'a' + i as u8]);
            std::fs::remove_file(&file.path).unwrap();
        }
    }

    #[test]
    fn ingest_copies_and_never_overwrites() {
        let tmp = std::env::temp_dir().join(format!("coucou-test-{}", std::process::id()));
        std::fs::create_dir_all(&tmp).unwrap();
        let source = tmp.join("note.txt");
        std::fs::write(&source, b"hello").unwrap();

        let first = ingest(source.to_str().unwrap()).unwrap();
        assert_eq!(first.name, "note.txt");
        assert_eq!(std::fs::read(&first.path).unwrap(), b"hello");

        // A second drop of the same name must not clobber the first copy.
        std::fs::write(&source, b"second").unwrap();
        let second = ingest(source.to_str().unwrap()).unwrap();
        assert_ne!(first.path, second.path);
        assert_eq!(std::fs::read(&first.path).unwrap(), b"hello");
        assert_eq!(std::fs::read(&second.path).unwrap(), b"second");

        // Folders are refused rather than silently ignored.
        assert!(ingest(tmp.to_str().unwrap()).is_err());

        // An ancient source must not arrive already older than the sweep window.
        let old_source = tmp.join("ancient.txt");
        std::fs::write(&old_source, b"old").unwrap();
        let long_ago = SystemTime::now() - KEEP_FOR - Duration::from_secs(60 * 60);
        std::fs::File::options()
            .write(true)
            .open(&old_source)
            .unwrap()
            .set_modified(long_ago)
            .unwrap();
        let aged = ingest(old_source.to_str().unwrap()).unwrap();
        assert!(
            Path::new(&aged.path).exists(),
            "a file copied just now was swept as if it were a week old"
        );
        let _ = std::fs::remove_file(&aged.path);

        let _ = std::fs::remove_file(&first.path);
        let _ = std::fs::remove_file(&second.path);
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn upload_gate_refuses_programs_disguises_and_oversize() {
        // Programs and script-bearing types, whatever their contents.
        for name in ["a.exe", "a.bat", "a.lnk", "a.svg", "a.ps1", "a.dll", "a.zip", "noext", ".env"] {
            assert!(ingest_bytes(name, b"hello").is_err(), "{name}");
        }
        // Renamed programs and mismatched contents.
        assert!(ingest_bytes("a.txt", b"MZ\x90\x00program").is_err());
        assert!(ingest_bytes("a.pdf", b"MZ\x90\x00program").is_err());
        assert!(ingest_bytes("a.png", b"<svg onload=alert(1)>").is_err());
        assert!(ingest_bytes("a.epub", b"not a zip").is_err());
        assert!(ingest_bytes("a.mp3", b"plain text").is_err());
        assert!(ingest_bytes("a.txt", b"a\0b").is_err());
        // Size caps per kind, without allocating the files.
        assert!(check_upload("pdf", b"%PDF-", MAX_DOCUMENT + 1).is_err());
        assert!(check_upload("mp3", b"ID3", MAX_AUDIO + 1).is_err());
        assert!(check_upload("mp3", b"ID3", MAX_DOCUMENT + 1).is_ok());
        // Quota counts what is already in the inbox.
        let dir = std::env::temp_dir().join(format!("coucou-quota-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("x.txt"), b"12345").unwrap();
        assert!(check_quota(&dir, INBOX_QUOTA).is_err());
        assert!(check_quota(&dir, 10).is_ok());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn normal_files_still_ingest_under_inert_random_names() {
        let cases: &[(&str, &[u8], &str)] = &[
            ("notes.txt", b"hello", "txt"),
            ("book.pdf", b"%PDF-1.7 rest", "pdf"),
            ("novel.epub", b"PK\x03\x04rest", "epub"),
            ("scan.png", &[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a, 1], "png"),
            ("song.mp3", b"ID3\x04\x00rest", "mp3"),
            ("readme.markdown", b"# Hi", "md"),
            // Code keeps working stored as inert text; HTML is a
            // supported document now, stored under the inert .anfhtml
            // extension so it can never render as a page from the inbox.
            ("app.js", b"console.log(1)", "txt"),
            ("page.html", b"<p>hi</p>", "anfhtml"),
            ("tool.py", b"#!/usr/bin/env python3\nprint(1)", "txt"),
        ];
        for (name, bytes, stored) in cases {
            let dropped = ingest_bytes(name, bytes).unwrap_or_else(|e| panic!("{name}: {e}"));
            assert_eq!(dropped.name, *name, "display name is preserved");
            let path = Path::new(&dropped.path);
            assert_eq!(path.extension().unwrap().to_string_lossy(), *stored, "{name}");
            assert_ne!(path.file_name().unwrap().to_string_lossy(), *name, "{name} stored name is not the original");
            assert_eq!(std::fs::read(path).unwrap().as_slice(), *bytes);
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                assert_eq!(std::fs::metadata(path).unwrap().permissions().mode() & 0o111, 0);
            }
            std::fs::remove_file(path).unwrap();
        }
        // The neutralised type stays readable in the stem.
        let dropped = ingest_bytes("app.js", b"x=1").unwrap();
        assert!(dropped.path.contains("app.js-"), "{}", dropped.path);
        std::fs::remove_file(&dropped.path).unwrap();
    }

    #[test]
    fn a_sweep_from_another_drop_never_removes_a_copy_still_being_stamped() {
        // CopyFileEx gives the copy the source's old timestamp until `ingest`
        // restamps it. A sweep running for another drop in that gap used to
        // delete the fresh copy (Windows CI flake, files.rs:217).
        let tmp = std::env::temp_dir().join(format!("coucou-sweep-race-{}", std::process::id()));
        std::fs::create_dir_all(&tmp).unwrap();
        let old_source = tmp.join("ancient-race.txt");
        std::fs::write(&old_source, b"old").unwrap();
        let long_ago = SystemTime::now() - KEEP_FOR - Duration::from_secs(60 * 60);
        std::fs::File::options().write(true).open(&old_source).unwrap().set_modified(long_ago).unwrap();

        // A private inbox: other tests point HOME elsewhere mid-run.
        let dir = tmp.join("inbox");
        std::fs::create_dir_all(&dir).unwrap();
        let stop = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
        let sweeper = {
            let (stop, dir) = (stop.clone(), dir.clone());
            std::thread::spawn(move || {
                while !stop.load(std::sync::atomic::Ordering::Relaxed) {
                    sweep(&dir);
                    std::thread::yield_now();
                }
            })
        };
        let mut lost = 0;
        for _ in 0..300 {
            let copy = copy_into(&dir, &old_source, "ancient-race.txt").unwrap();
            if !copy.exists() {
                lost += 1;
            }
            let _ = std::fs::remove_file(&copy);
        }
        stop.store(true, std::sync::atomic::Ordering::Relaxed);
        sweeper.join().unwrap();
        let _ = std::fs::remove_dir_all(&tmp);
        assert_eq!(lost, 0, "a concurrent sweep deleted {lost} of 300 fresh copies");
    }
}
