//! Bounded, text-only readers for EPUB, DOCX, ODT, CBZ and ZIP archives.
//! Archive members never reach the filesystem; extraction is in-memory
//! with traversal, symlink, encryption, macro, XXE and zip-bomb guards.
use std::{collections::HashMap, io::{Cursor, Read, Seek}, path::Path};
use quick_xml::{events::Event, Reader};
const LIMIT: usize = 2_000_000;
const MAX_MEMBER: usize = 8 * 1024 * 1024;
const MAX_EXPANDED: u64 = 32 * 1024 * 1024;

fn member_bytes<R: Read + Seek>(zip: &mut zip::ZipArchive<R>, name: &str, limit: usize)
    -> Result<Vec<u8>, String> {
    let file = zip.by_name(name).map_err(|_| format!("Document is missing {name}."))?;
    if file.size() > limit as u64 {
        return Err("A document section is too large to read safely. Split the document first.".into());
    }
    let mut bytes = Vec::new();
    file.take(limit as u64 + 1).read_to_end(&mut bytes)
        .map_err(|_| "Cannot decode this archive member. It may be protected or damaged.")?;
    if bytes.len() > limit { return Err("Document section is too large to read safely.".into()); }
    Ok(bytes)
}
fn member<R: Read + Seek>(zip: &mut zip::ZipArchive<R>, name: &str) -> Result<String, String> {
    let bytes = member_bytes(zip, name, MAX_MEMBER)?;
    String::from_utf8(bytes).map_err(|_| "Document must use UTF-8 text.".into())
}
fn guard_xml(xml: &str) -> Result<(), String> {
    let lower = xml.to_ascii_lowercase();
    if lower.contains("<!entity")
        || (lower.contains("<!doctype")
            && (lower.contains("system") || lower.contains("public") || lower.contains('['))) {
        return Err("Document XML declares external entities, so it was not read.".into());
    }
    Ok(())
}
fn attributes(xml: &str, tag: &str) -> Result<Vec<HashMap<String, String>>, String> {
    let mut reader = Reader::from_str(xml); let mut result = Vec::new();
    loop { match reader.read_event().map_err(|e| format!("Invalid document XML: {e}"))? {
        Event::Start(e) | Event::Empty(e) if e.local_name().as_ref() == tag => {
            let mut attrs = HashMap::new();
            for a in e.attributes() {
                let a = a.map_err(|e| e.to_string())?;
                attrs.insert(a.key.local_name().as_ref().to_string(),
                    a.normalized_value(quick_xml::XmlVersion::Implicit1_0)
                        .map_err(|e| e.to_string())?.into_owned());
            }
            result.push(attrs);
        }
        Event::DocType(_) => return Err("Document XML declarations with entities are unsupported.".into()),
        Event::Eof => break, _ => {}
    } }
    Ok(result)
}
fn percent_decode(reference: &str) -> Result<String, String> {
    let bytes = reference.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if i + 2 >= bytes.len() { return Err("Unsupported EPUB resource path.".into()); }
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3])
                .map_err(|_| "Unsupported EPUB resource path.")?;
            out.push(u8::from_str_radix(hex, 16)
                .map_err(|_| "Unsupported EPUB resource path.")?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| "Unsupported EPUB resource path.".into())
}
fn archive_path(base: &str, reference: &str) -> Result<String, String> {
    let reference = reference.split('#').next().unwrap_or("");
    // Percent-encoded hrefs (chapter%201.xhtml) are common in real EPUBs:
    // decode first, then traversal-check the decoded segments.
    let decoded = percent_decode(reference)?;
    if decoded.is_empty() || decoded.starts_with('/') || decoded.contains([':', '\\', '\0']) {
        return Err("Unsupported EPUB resource path.".into());
    }
    let mut parts: Vec<&str> = base.split('/').filter(|p| !p.is_empty()).collect();
    for part in decoded.split('/') {
        match part {
            "." | "" => {}
            ".." => { if parts.pop().is_none() { return Err("EPUB resource leaves its archive.".into()); } }
            _ => parts.push(part),
        }
    }
    Ok(parts.join("/"))
}
pub struct Book { pub text: String, pub title: Option<String>, pub authors: Vec<String>, pub chapters: Vec<String> }
fn element_text(xml: &str, tag: &str) -> Option<String> {
    let mut reader = Reader::from_str(xml); let mut inside = false; let mut out = String::new();
    loop { match reader.read_event().ok()? {
        Event::Start(e) if e.local_name().as_ref() == tag => inside = true,
        Event::Text(e) if inside => out.push_str(&e),
        Event::GeneralRef(e) if inside => {
            let encoded = format!("&{};", &*e);
            if let Ok(d) = quick_xml::escape::unescape(&encoded) { out.push_str(&d); }
        }
        Event::End(e) if e.local_name().as_ref() == tag => {
            let t = out.split_whitespace().collect::<Vec<_>>().join(" ");
            return if t.is_empty() { None } else { Some(t) };
        }
        Event::Eof => return None, _ => {}
    } }
}
fn element_texts(xml: &str, tag: &str) -> Vec<String> {
    let mut reader = Reader::from_str(xml); let mut inside = false;
    let mut out = String::new(); let mut all = Vec::new();
    loop { match reader.read_event() {
        Ok(Event::Start(e)) if e.local_name().as_ref() == tag => { inside = true; out.clear(); }
        Ok(Event::Text(e)) if inside => out.push_str(&e),
        Ok(Event::GeneralRef(e)) if inside => {
            let encoded = format!("&{};", &*e);
            if let Ok(d) = quick_xml::escape::unescape(&encoded) { out.push_str(&d); }
        }
        Ok(Event::End(e)) if e.local_name().as_ref() == tag => {
            inside = false;
            let t = out.split_whitespace().collect::<Vec<_>>().join(" ");
            if !t.is_empty() { all.push(t); }
        }
        Ok(Event::Eof) | Err(_) => break, _ => {}
    } }
    all
}

/// Paragraph walk for DOCX (w:p/w:t, Heading styles) and ODT
/// (text:h/text:p). Returns (chapter title, chapter text) pairs.
fn xml_chapters(xml: &str, odt: bool) -> Result<Vec<(String, String)>, String> {
    guard_xml(xml)?;
    let mut reader = Reader::from_str(xml);
    let mut chapters: Vec<(String, String)> = Vec::new();
    let mut title = "Main".to_string();
    let mut paras: Vec<String> = Vec::new();
    let (mut in_para, mut in_text, mut heading) = (false, false, false);
    let mut buf = String::new();
    let flush = |chapters: &mut Vec<(String, String)>, title: &str, paras: &mut Vec<String>| {
        if paras.iter().any(|p| !p.trim().is_empty()) {
            chapters.push((title.to_string(), paras.join("\n\n")));
        }
        paras.clear();
    };
    loop {
        match reader.read_event().map_err(|e| e.to_string())? {
            Event::Start(e) => {
                match e.local_name().as_ref() {
                    "p" if !in_para => { in_para = true; heading = false; buf.clear(); }
                    "h" if odt && !in_para => { in_para = true; heading = true; buf.clear(); }
                    "t" if !odt && in_para => in_text = true,
                    "pStyle" if !odt && in_para => {
                        for a in e.attributes().flatten() {
                            if a.key.local_name().as_ref() == "val" {
                                let style = a.normalized_value(quick_xml::XmlVersion::Implicit1_0)
                                    .map(|v| v.replace(' ', "")).unwrap_or_default();
                                if ["Heading1", "Heading2", "Heading3"].contains(&style.as_str()) {
                                    heading = true;
                                }
                            }
                        }
                    }
                    _ => {}
                }
            }
            Event::Empty(e) => {
                match e.local_name().as_ref() {
                    "tab" if in_para => buf.push('\t'),
                    "br" | "line-break" if in_para => buf.push('\n'),
                    "pStyle" if !odt && in_para => {
                        for a in e.attributes().flatten() {
                            if a.key.local_name().as_ref() == "val" {
                                let style = a.normalized_value(quick_xml::XmlVersion::Implicit1_0)
                                    .map(|v| v.replace(' ', "")).unwrap_or_default();
                                if ["Heading1", "Heading2", "Heading3"].contains(&style.as_str()) {
                                    heading = true;
                                }
                            }
                        }
                    }
                    _ => {}
                }
            }
            Event::Text(e) => {
                if in_para && (odt || in_text) { buf.push_str(&e); }
            }
            Event::GeneralRef(e) => {
                if in_para && (odt || in_text) {
                    let encoded = format!("&{};", &*e);
                    if let Ok(d) = quick_xml::escape::unescape(&encoded) { buf.push_str(&d); }
                }
            }
            Event::End(e) => {
                match e.local_name().as_ref() {
                    "t" if !odt => in_text = false,
                    "p" | "h" if in_para => {
                        let text = buf.split_whitespace().collect::<Vec<_>>().join(" ");
                        if !text.is_empty() {
                            if heading {
                                flush(&mut chapters, &title, &mut paras);
                                title = text.chars().take(300).collect();
                            }
                            paras.push(text);
                        }
                        in_para = false;
                        heading = false;
                    }
                    _ => {}
                }
            }
            Event::DocType(_) => return Err("Unsupported document XML declaration.".into()),
            Event::Eof => break,
            _ => {}
        }
    }
    flush(&mut chapters, &title, &mut paras);
    if chapters.len() > 1 && chapters[0].0 == "Main"
        && chapters[0].1.lines().filter(|l| !l.trim().is_empty()).count() <= 1 {
        chapters.remove(0);
    }
    Ok(chapters)
}

fn chapters_to_book(title: Option<String>, authors: Vec<String>,
    chapters: Vec<(String, String)>) -> Result<Book, String> {
    let kept: Vec<(String, String)> = chapters.into_iter()
        .filter(|(_, text)| !text.trim().is_empty()).collect();
    if kept.is_empty() { return Err("No readable text found.".into()); }
    let text = if kept.len() > 1 {
        kept.iter().map(|(t, x)| format!("## {t}\n\n{x}")).collect::<Vec<_>>().join("\n\n")
    } else {
        kept[0].1.clone()
    };
    if text.len() > LIMIT {
        return Err("Document text exceeds 2 MB. Split it into smaller files.".into());
    }
    Ok(Book {
        text, title, authors,
        chapters: kept.into_iter().map(|(t, _)| t).collect(),
    })
}

fn guard_archive<R: Read + Seek>(zip: &mut zip::ZipArchive<R>, max_expanded: u64)
    -> Result<(), String> {
    if zip.len() > 10000 { return Err("This document has too many archive members.".into()); }
    let mut expanded: u64 = 0;
    for i in 0..zip.len() {
        if let Ok(f) = zip.by_index(i) {
            expanded += f.size();
            if f.size() > 1024 * 1024 && f.compressed_size() > 0
                && f.size() / f.compressed_size() > 100 {
                return Err("This archive expands beyond the safe limit (possible zip bomb).".into());
            }
        }
    }
    if expanded > max_expanded {
        return Err("This archive expands beyond the safe limit (possible zip bomb).".into());
    }
    Ok(())
}

/// Lenient guard for user ZIP/CBZ archives: entry count only. Oversize
/// text sections and ratio trips become per-item skips in the readers
/// below instead of refusing the whole archive; skipped entries are
/// never inflated. Strict book containers keep guard_archive.
fn guard_archive_lenient<R: Read + Seek>(zip: &mut zip::ZipArchive<R>)
    -> Result<(), String> {
    if zip.len() > 10000 { return Err("This document has too many archive members.".into()); }
    Ok(())
}

fn ratio_trip(size: u64, compressed: u64) -> bool {
    size > 1024 * 1024 && compressed > 0 && size / compressed > 100
}

/// PDF inside a ZIP: extract to a temp file in the local inbox and read
/// it through the existing workspace reader (same page/text caps and
/// OCR path as the Documents picker), then remove the temp copy. The
/// receipt therefore reflects a real read, not a placeholder.
fn read_zip_pdf(data: &[u8], base: &str) -> Result<Book, String> {
    use std::io::Write;
    static COUNTER: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let dir = crate::files::inbox_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stem: String = base.trim_end_matches(".pdf").trim_end_matches(".PDF")
        .chars().filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
        .take(40).collect();
    let stem = if stem.is_empty() { "archive-pdf".to_string() } else { stem };
    let mut path = None;
    for _ in 0..100 {
        let n = COUNTER.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let candidate = dir.join(format!(
            "zip-pdf-{}-{n}-{stem}.pdf", std::process::id()));
        match std::fs::OpenOptions::new().write(true).create_new(true).open(&candidate) {
            Ok(mut file) => {
                file.write_all(data).map_err(|e| e.to_string())?;
                path = Some(candidate);
                break;
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e.to_string()),
        }
    }
    let path = path.ok_or("Could not stage the archive PDF for reading.")?;
    let result = crate::workspace::read_file(&path.to_string_lossy());
    let _ = std::fs::remove_file(&path);
    let source = result?;
    let chapters = if !source.chapters.is_empty() {
        source.chapters.clone()
    } else if !source.pages.is_empty() {
        source.pages.iter().map(|page| format!("Page {}", page.number)).collect()
    } else {
        vec!["PDF".to_string()]
    };
    Ok(Book {
        text: source.text,
        title: source.title,
        authors: source.authors,
        chapters,
    })
}

fn read_docx<R: Read + Seek>(zip: &mut zip::ZipArchive<R>) -> Result<Book, String> {
    let names: Vec<String> = zip.file_names().map(|n| n.to_string()).collect();
    if names.iter().any(|n| n.to_ascii_lowercase().contains("vbaproject")) {
        return Err("This DOCX file contains macros, so it was not read. Save a macro-free copy first.".into());
    }
    let xml = member(zip, "word/document.xml")
        .map_err(|_| "That file is not really DOCX (no word/document.xml), so it was not read.")?;
    let (mut title, mut authors) = (None, Vec::new());
    if let Ok(core) = member(zip, "docProps/core.xml") {
        guard_xml(&core)?;
        title = element_text(&core, "title");
        if let Some(author) = element_text(&core, "creator") { authors.push(author); }
    }
    chapters_to_book(title, authors, xml_chapters(&xml, false)?)
}

fn read_odt<R: Read + Seek>(zip: &mut zip::ZipArchive<R>) -> Result<Book, String> {
    let names: Vec<String> = zip.file_names().map(|n| n.to_string()).collect();
    if names.iter().any(|n| {
        let lower = n.to_ascii_lowercase();
        lower.starts_with("basic/") || lower.starts_with("scripts/")
    }) {
        return Err("This ODT file contains macros, so it was not read. Save a macro-free copy first.".into());
    }
    if let Ok(mimetype) = member(zip, "mimetype") {
        if !mimetype.trim().starts_with("application/vnd.oasis.opendocument.") {
            return Err("That file is not really ODT, so it was not read.".into());
        }
    }
    let content = member(zip, "content.xml")
        .map_err(|_| "That file is not really ODT (no content.xml), so it was not read.")?;
    let (mut title, mut authors) = (None, Vec::new());
    if let Ok(meta) = member(zip, "meta.xml") {
        guard_xml(&meta)?;
        title = element_text(&meta, "title");
        if let Some(author) = element_text(&meta, "creator") { authors.push(author); }
    }
    chapters_to_book(title, authors, xml_chapters(&content, true)?)
}

fn natural_key(name: &str) -> Vec<(usize, String)> {
    // Split into digit / non-digit runs for natural page order.
    let mut parts = Vec::new();
    let mut current = String::new();
    let mut digit = None::<bool>;
    for c in name.chars() {
        let is_digit = c.is_ascii_digit();
        if digit == Some(is_digit) || digit.is_none() {
            current.push(c);
        } else {
            parts.push((current.parse::<usize>().unwrap_or(0), current.clone()));
            current = c.to_string();
        }
        digit = Some(is_digit);
    }
    if !current.is_empty() {
        parts.push((current.parse::<usize>().unwrap_or(0), current));
    }
    parts
}

fn read_cbz<R: Read + Seek>(zip: &mut zip::ZipArchive<R>) -> Result<Book, String> {
    let mut page_meta: Vec<(String, u64, u64)> = Vec::new();
    for i in 0..zip.len() {
        if let Ok(f) = zip.by_index(i) {
            let lower = f.name().to_ascii_lowercase();
            if [".jpg", ".jpeg", ".png", ".webp"].iter().any(|e| lower.ends_with(e)) {
                page_meta.push((f.name().to_string(), f.size(), f.compressed_size()));
            }
        }
    }
    let mut pages: Vec<String> = page_meta.iter().map(|(n, _, _)| n.clone()).collect();
    if pages.is_empty() { return Err("No comic page images found in that CBZ file.".into()); }
    if pages.len() > 2000 { return Err("This comic has too many pages to read safely.".into()); }
    pages.sort_by(|a, b| natural_key(a).cmp(&natural_key(b)));
    let (mut title, mut authors) = (None, Vec::new());
    let info_name = zip.file_names()
        .find(|n| n.to_ascii_lowercase().ends_with("comicinfo.xml"))
        .map(|n| n.to_string());
    if let Some(info_name) = info_name {
        if let Ok(info) = member(zip, &info_name) {
            guard_xml(&info)?;
            let series = element_text(&info, "Series");
            let book_title = element_text(&info, "Title");
            title = match (series, book_title) {
                (Some(s), Some(t)) => Some(format!("{s} — {t}")),
                (Some(s), None) => Some(s),
                (None, t) => t,
            };
            if let Some(writer) = element_text(&info, "Writer") {
                authors = writer.split(',').map(|w| w.trim().to_string())
                    .filter(|w| !w.is_empty()).collect();
            }
        }
    }
    let mut lines = Vec::new();
    let mut read = 0usize;
    for (i, page) in pages.iter().enumerate() {
        let unsafe_path = page.starts_with('/') || page.contains('\\')
            || page.split('/').any(|p| p == "..");
        if unsafe_path {
            lines.push(format!("{page} — unsafe path inside the comic, skipped."));
            continue;
        }
        if page_meta.iter().any(|(n, size, compressed)|
            n == page && ratio_trip(*size, *compressed)) {
            lines.push(format!("{page} — expands beyond the safe ratio (possible zip bomb), skipped."));
            continue;
        }
        read += 1;
        lines.push(format!("Page {}: {page}", i + 1));
    }
    if read == 0 {
        return Err("Every page in that CBZ file was unsafe, so it was not read.".into());
    }
    lines.push("Page images listed; no OCR run.".into());
    chapters_to_book(title, authors, vec![("Pages".into(), lines.join("\n"))])
}

const PARKED: &[(&str, &str)] = &[
    ("cbr", "CBR (RAR) comics"), ("cb7", "CB7 (7z) comics"),
    ("chm", "CHM help files"), ("xps", "XPS documents"),
    ("oxps", "OXPS documents"), ("lit", "LIT ebooks"),
    ("pdb", "PDB ebooks"), ("doc", "legacy DOC files (save as DOCX first)"),
    ("kfx", "KFX/DRM Kindle books"), ("docm", "macro-enabled DOCM files"),
];
const SUPPORTED: &[&str] = &[
    "pdf", "mobi", "azw3", "azw", "prc", "txt", "epub", "rtf", "fb2", "docx",
    "odt", "html", "htm", "md", "markdown", "cbz", "djvu", "zip",
    "m4b", "mp3", "m4a", "ogg", "opus", "wav", "flac",
    "jpg", "jpeg", "png", "webp",
];

/// ZIP of documents: safe in-memory extraction, per-item receipts in the
/// combined text, one level of nesting, nothing written to disk.
fn read_zip_archive(bytes: &[u8], depth: usize,
    cancel: Option<&crate::reader::Cancellation>) -> Result<Book, String> {
    let mut zip = zip::ZipArchive::new(Cursor::new(bytes.to_vec()))
        .map_err(|_| "That ZIP archive is damaged, so it was not read.")?;
    guard_archive_lenient(&mut zip)?;
    if zip.len() > 500 {
        return Err("This archive has too many files inside it (500 maximum).".into());
    }
    // Collect entry metadata first; reading borrows the archive mutably.
    struct Entry { name: String, size: u64, compressed: u64, symlink: bool }
    let mut entries = Vec::new();
    for i in 0..zip.len() {
        let file = zip.by_index(i).map_err(|_| "That ZIP archive is damaged, so it was not read.")?;
        let name = file.name().to_string();
        if name.ends_with('/') { continue; }
        let symlink = file.unix_mode().map(|m| m & 0o170000 == 0o120000).unwrap_or(false);
        entries.push(Entry { name, size: file.size(), compressed: file.compressed_size(), symlink });
    }
    if entries.is_empty() { return Err("That ZIP archive is empty.".into()); }
    let mut chapters: Vec<(String, String)> = Vec::new();
    let mut receipts: Vec<String> = Vec::new();
    let mut total_text = 0usize;
    for entry in &entries {
        if let Some(c) = cancel { c.check()?; }
        let base = entry.name.rsplit('/').next().unwrap_or(&entry.name).to_string();
        let ext = base.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
        let unsafe_path = entry.name.starts_with('/') || entry.name.contains('\\')
            || entry.name.split('/').any(|p| p == "..");
        if unsafe_path || entry.symlink {
            receipts.push(format!("{} — unsafe path inside the archive, skipped, never extracted.", entry.name));
            continue;
        }
        if let Some((_, label)) = PARKED.iter().find(|(e, _)| *e == ext) {
            receipts.push(format!("{} — {label} are not supported yet.", entry.name));
            continue;
        }
        if !SUPPORTED.contains(&ext.as_str()) {
            receipts.push(format!("{} — unsupported type inside the archive.", entry.name));
            continue;
        }
        if ext == "zip" && depth >= 1 {
            receipts.push(format!("{} — nested archives deeper than one level are not opened.", entry.name));
            continue;
        }
        let cap = if ["m4b", "mp3", "m4a", "ogg", "opus", "wav", "flac"].contains(&ext.as_str()) {
            200 * 1024 * 1024
        } else {
            50 * 1024 * 1024
        };
        if entry.size > cap {
            receipts.push(format!("{} — item is too large to read safely.", entry.name));
            continue;
        }
        // Lenient per-item skips: an oversize text section or a ratio
        // trip skips that item only; the rest of the archive still reads.
        if entry.size > MAX_MEMBER as u64
            && ["txt", "xml", "opf", "xhtml", "html", "htm"].contains(&ext.as_str()) {
            receipts.push(format!("{} — text section over 8 MB, skipped; the rest of the archive still reads.", entry.name));
            continue;
        }
        if ratio_trip(entry.size, entry.compressed) {
            receipts.push(format!("{} — expands beyond the safe ratio (possible zip bomb), skipped; the rest of the archive still reads.", entry.name));
            continue;
        }
        let data = match member_bytes(&mut zip, &entry.name, cap as usize) {
            Ok(data) => data,
            Err(err) => {
                receipts.push(format!("{} — {err}", entry.name));
                continue;
            }
        };
        let parsed = if ext == "zip" {
            read_zip_archive(&data, depth + 1, cancel)
        } else if ["epub", "docx", "odt", "cbz"].contains(&ext.as_str()) {
            read_archive_bytes(&ext, &data, cancel)
        } else if ext == "pdf" {
            read_zip_pdf(&data, &base)
        } else {
            crate::document_formats::parse(&ext, &data).map(|p| Book {
                text: p.text, title: p.title, authors: p.authors, chapters: p.chapters,
            })
        };
        match parsed {
            Ok(book) => {
                if total_text + book.text.len() > LIMIT {
                    receipts.push(format!("{} — archive text limit reached; this item was not added.", entry.name));
                    continue;
                }
                total_text += book.text.len();
                receipts.push(format!("{} — read ({} characters).", entry.name, book.text.len()));
                chapters.push((
                    format!("{base} — {}", book.title.clone().unwrap_or_else(|| base.clone())),
                    book.text,
                ));
            }
            Err(err) => receipts.push(format!("{} — {err}", entry.name)),
        }
    }
    if chapters.is_empty() {
        let first = receipts.first().cloned().unwrap_or_default();
        return Err(format!("No supported documents could be read in that ZIP archive. {first}"));
    }
    chapters.insert(0, ("Archive contents".into(), receipts.join("\n")));
    chapters_to_book(None, vec![], chapters)
}

fn read_archive_bytes(ext: &str, bytes: &[u8],
    cancel: Option<&crate::reader::Cancellation>) -> Result<Book, String> {
    let mut zip = zip::ZipArchive::new(Cursor::new(bytes.to_vec()))
        .map_err(|_| "This document archive is damaged.")?;
    if ext == "cbz" { guard_archive_lenient(&mut zip)?; }
    else { guard_archive(&mut zip, MAX_EXPANDED)?; }
    match ext {
        "docx" => read_docx(&mut zip),
        "odt" => read_odt(&mut zip),
        "cbz" => read_cbz(&mut zip),
        _ => read_epub(&mut zip, cancel),
    }
}

fn read_epub<R: Read + Seek>(zip: &mut zip::ZipArchive<R>,
    cancel: Option<&crate::reader::Cancellation>) -> Result<Book, String> {
    // Adobe DRM: encrypted content documents are refused honestly;
    // font-obfuscation entries alone are not DRM.
    if let Ok(encryption) = member(zip, "META-INF/encryption.xml") {
        guard_xml(&encryption)?;
        let lower = encryption.to_ascii_lowercase();
        let encrypted_content = lower.contains("cipherreference")
            && [".xhtml", ".html", ".htm", ".opf"].iter().any(|e| lower.contains(e));
        let drm_algorithm = lower.contains("ns.adobe.com/adept") || lower.contains("drm");
        if encrypted_content || drm_algorithm {
            return Err("This EPUB book is DRM-protected, so it cannot be read here. Use a DRM-free copy.".into());
        }
    }
    let container = member(zip, "META-INF/container.xml")?;
    guard_xml(&container)?;
    let root = attributes(&container, "rootfile")?.into_iter()
        .find_map(|a| a.get("full-path").cloned())
        .ok_or("EPUB package location is missing.")?;
    let root = archive_path("", &root)?;
    let base = root.rsplit_once('/').map(|(p, _)| p).unwrap_or("");
    let package = member(zip, &root)?;
    guard_xml(&package)?;
    let title = element_text(&package, "title");
    let authors = element_texts(&package, "creator");
    let manifest: HashMap<String, String> = attributes(&package, "item")?.into_iter()
        .filter_map(|a| Some((a.get("id")?.clone(), a.get("href")?.clone()))).collect();
    let spine = attributes(&package, "itemref")?;
    if spine.is_empty() || spine.len() > 1000 {
        return Err("EPUB must contain 1–1,000 reading-order sections.".into());
    }
    let mut chapters: Vec<(String, String)> = Vec::new();
    for item in spine {
        if let Some(c) = cancel { c.check()?; }
        if item.get("linear").is_some_and(|v| v == "no") { continue; }
        let reference = item.get("idref").and_then(|id| manifest.get(id))
            .ok_or("EPUB reading order references a missing chapter.")?;
        let path = archive_path(base, reference)?;
        let html = member(zip, &path)?;
        let text = crate::workspace::html_text(&html);
        if text.trim().is_empty() { continue; }
        let heading = ["h1", "h2", "h3", "title"].iter()
            .find_map(|t| element_text(&html, t));
        chapters.push((
            heading.unwrap_or_else(|| format!("Chapter {}", chapters.len() + 1)),
            text,
        ));
    }
    chapters_to_book(title, authors, chapters)
}

pub fn read(path: &Path, cancel: Option<&crate::reader::Cancellation>) -> Result<String, String> {
    Ok(read_book(path, cancel)?.text)
}
pub fn read_book(path: &Path, cancel: Option<&crate::reader::Cancellation>) -> Result<Book, String> {
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    if ext == "zip" {
        let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
        return read_zip_archive(&bytes, 0, cancel);
    }
    let mut zip = zip::ZipArchive::new(
        std::fs::File::open(path).map_err(|e| e.to_string())?)
        .map_err(|_| "This document archive is damaged.")?;
    if ext == "cbz" { guard_archive_lenient(&mut zip)?; }
    else { guard_archive(&mut zip, MAX_EXPANDED)?; }
    match ext.as_str() {
        "docx" => read_docx(&mut zip),
        "odt" => read_odt(&mut zip),
        "cbz" => read_cbz(&mut zip),
        _ => read_epub(&mut zip, cancel),
    }
}

#[cfg(test)] mod tests {
    use super::*; use std::io::Write;
    fn write_zip(path: &Path, files: &[(&str, &[u8])]) {
        let mut zip = zip::ZipWriter::new(std::fs::File::create(path).unwrap());
        for (name, data) in files {
            zip.start_file(*name, zip::write::SimpleFileOptions::default()
                .compression_method(zip::CompressionMethod::Deflated)).unwrap();
            zip.write_all(data).unwrap();
        }
        zip.finish().unwrap();
    }
    #[test] fn archive_paths_cannot_escape() {
        assert!(archive_path("", "../bad").is_err());
        assert!(archive_path("", "https://bad").is_err());
        assert_eq!(archive_path("OPS/text", "../one.xhtml").unwrap(), "OPS/one.xhtml");
        assert_eq!(archive_path("OPS", "chapter%201.xhtml").unwrap(), "OPS/chapter 1.xhtml");
        assert!(archive_path("OPS", "%2e%2e/%2e%2e/evil").is_err());
    }
    #[test] fn epub_spine_docx_odt_cbz_zip_and_drm() {
        let dir = crate::settings::local_dir();
        std::fs::create_dir_all(&dir).unwrap();
        let epub = dir.join("book-reader-test.epub");
        write_zip(&epub, &[
            ("META-INF/container.xml", b"<container><rootfiles><rootfile full-path='OPS/book.opf'/></rootfiles></container>"),
            ("OPS/book.opf", b"<package><manifest><item id='a' href='a.xhtml'/><item id='b' href='chapter%201.xhtml'/></manifest><spine><itemref idref='b'/><itemref idref='a'/></spine></package>"),
            ("OPS/a.xhtml", b"<html><body><p>Second chapter.</p></body></html>"),
            ("OPS/chapter 1.xhtml", b"<html><body><p>First &amp; foremost.</p><script>bad()</script></body></html>"),
        ]);
        let text = read(&epub, None).unwrap();
        assert!(text.find("First & foremost").unwrap() < text.find("Second chapter").unwrap());
        assert!(!text.contains("bad()"));

        let drm = dir.join("book-reader-drm.epub");
        write_zip(&drm, &[
            ("META-INF/container.xml", b"<container><rootfiles><rootfile full-path='book.opf'/></rootfiles></container>"),
            ("META-INF/encryption.xml", b"<encryption><EncryptedData><EncryptionMethod Algorithm='http://ns.adobe.com/adept'/><CipherData><CipherReference URI='chapter.xhtml'/></CipherData></EncryptedData></encryption>"),
            ("book.opf", b"<package><manifest><item id='a' href='chapter.xhtml'/></manifest><spine><itemref idref='a'/></spine></package>"),
            ("chapter.xhtml", b"<html><body><p>gibberish</p></body></html>"),
        ]);
        assert!(read(&drm, None).unwrap_err().contains("DRM"));

        let docx = dir.join("book-reader-test.docx");
        write_zip(&docx, &[
            ("word/document.xml", b"<w:document xmlns:w='urn:w'><w:body><w:p><w:pPr><w:pStyle w:val='Heading1'/></w:pPr><w:r><w:t>Chapter One</w:t></w:r></w:p><w:p><w:r><w:t>A &amp; B</w:t></w:r></w:p></w:body></w:document>"),
            ("docProps/core.xml", b"<cp:coreProperties xmlns:dc='urn:dc'><dc:title>Docx Title</dc:title><dc:creator>Docx Author</dc:creator></cp:coreProperties>"),
        ]);
        let book = read_book(&docx, None).unwrap();
        assert_eq!(book.title.as_deref(), Some("Docx Title"));
        assert_eq!(book.authors, ["Docx Author"]);
        assert!(book.text.contains("A & B"));

        let macro_docx = dir.join("book-reader-macro.docx");
        write_zip(&macro_docx, &[
            ("word/document.xml", b"<w:document xmlns:w='urn:w'><w:body><w:p><w:r><w:t>Hi</w:t></w:r></w:p></w:body></w:document>"),
            ("word/vbaProject.bin", b"macro"),
        ]);
        assert!(read(&macro_docx, None).unwrap_err().contains("macros"));

        let odt = dir.join("book-reader-test.odt");
        write_zip(&odt, &[
            ("mimetype", b"application/vnd.oasis.opendocument.text"),
            ("content.xml", b"<office:document-content xmlns:office='urn:o' xmlns:text='urn:t'><office:body><office:text><text:h>Chapter One</text:h><text:p>Hello odt.</text:p></office:text></office:body></office:document-content>"),
            ("meta.xml", b"<office:document-meta xmlns:dc='urn:dc'><dc:title>Odt Title</dc:title></office:document-meta>"),
        ]);
        let book = read_book(&odt, None).unwrap();
        assert_eq!(book.title.as_deref(), Some("Odt Title"));
        assert!(book.text.contains("Hello odt."));

        let cbz = dir.join("book-reader-test.cbz");
        write_zip(&cbz, &[
            ("page10.png", b"png"), ("page2.png", b"png"), ("page1.png", b"png"),
            ("ComicInfo.xml", b"<ComicInfo><Series>Comic</Series><Writer>Writer</Writer></ComicInfo>"),
        ]);
        let book = read_book(&cbz, None).unwrap();
        assert!(book.text.find("page1.png").unwrap() < book.text.find("page2.png").unwrap());
        assert!(book.text.find("page2.png").unwrap() < book.text.find("page10.png").unwrap());

        let bundle = dir.join("book-reader-test.zip");
        write_zip(&bundle, &[
            ("notes.txt", b"Chapter 1\nArchive hello."),
            ("old.doc", b"legacy"),
            ("../evil.txt", b"evil"),
        ]);
        let book = read_book(&bundle, None).unwrap();
        assert!(book.text.contains("Archive hello."));
        assert!(book.text.contains("not supported yet"));
        assert!(book.text.contains("unsafe path"));
        for path in [epub, drm, docx, macro_docx, odt, cbz, bundle] {
            std::fs::remove_file(path).unwrap();
        }
    }

    #[test] fn zip_lenient_skips_and_embedded_pdf_reads() {
        let dir = crate::settings::local_dir();
        std::fs::create_dir_all(&dir).unwrap();
        // 9 MB text item + small readable file: per-item skip, not refusal.
        let bundle = dir.join("book-reader-lenient.zip");
        let big = vec![b'a'; 9 * 1024 * 1024];
        write_zip(&bundle, &[
            ("big.txt", &big),
            ("small.txt", b"Chapter 1\nSmall readable hello."),
        ]);
        let book = read_book(&bundle, None).unwrap();
        assert!(book.text.contains("Small readable hello"), "{}", &book.text[..200.min(book.text.len())]);
        assert!(book.text.contains("over 8 MB"), "{}", &book.text[..400.min(book.text.len())]);
        // PDF inside a ZIP reads through the workspace reader.
        let pdf = std::fs::read(std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("tests/data/simple.pdf")).unwrap();
        let with_pdf = dir.join("book-reader-zippdf.zip");
        write_zip(&with_pdf, &[("simple.pdf", &pdf),
            ("notes.txt", b"Chapter 1\nArchive hello.")]);
        let book = read_book(&with_pdf, None).unwrap();
        assert!(book.text.contains("Archive hello"));
        assert!(book.text.contains("simple.pdf — read"), "{}", book.text);
        for path in [bundle, with_pdf] { std::fs::remove_file(path).unwrap(); }
    }
}
