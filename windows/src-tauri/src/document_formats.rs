//! Bounded local parsers for MOBI/AZW3/PRC, RTF, FB2, legacy TXT, HTML,
//! Markdown, DjVu, audio and image metadata, so chat and the workspace
//! read them exactly like PDF/EPUB. Pure std, no network, DRM and
//! external XML entities refused. Mirrors shared/domain/document-intake.ts.

#[derive(Debug)]
pub struct Parsed {
    pub title: Option<String>,
    pub authors: Vec<String>,
    pub chapters: Vec<String>,
    pub text: String,
}

const MAX_TEXT: usize = 2_000_000;

fn finish(title: Option<String>, authors: Vec<String>, chapters: Vec<(String, String)>) -> Result<Parsed, String> {
    let kept: Vec<(String, String)> = chapters
        .into_iter()
        .map(|(t, x)| (t.trim().chars().take(300).collect::<String>(), x.trim().to_string()))
        .filter(|(_, x)| !x.is_empty())
        .collect();
    if kept.is_empty() {
        return Err("No readable text found.".into());
    }
    let text = if kept.len() > 1 {
        kept.iter().map(|(t, x)| format!("## {t}\n\n{x}")).collect::<Vec<_>>().join("\n\n")
    } else {
        kept[0].1.clone()
    };
    if text.len() > MAX_TEXT {
        return Err("Document text exceeds 2 MB. Split it into smaller files.".into());
    }
    Ok(Parsed {
        title: title.map(|t| t.trim().chars().take(300).collect()).filter(|t: &String| !t.is_empty()),
        authors: authors.into_iter().map(|a| a.trim().chars().take(300).collect::<String>())
            .filter(|a| !a.is_empty()).take(10).collect(),
        chapters: kept.into_iter().map(|(t, _)| t).collect(),
        text,
    })
}

fn cp1252(bytes: &[u8]) -> String {
    const HIGH: [char; 32] = [
        '€', '\u{81}', '‚', 'ƒ', '„', '…', '†', '‡', 'ˆ', '‰', 'Š', '‹', 'Œ', '\u{8d}', 'Ž', '\u{8f}',
        '\u{90}', '‘', '’', '“', '”', '•', '–', '—', '˜', '™', 'š', '›', 'œ', '\u{9d}', 'ž', 'Ÿ',
    ];
    bytes.iter().map(|&b| match b {
        0x80..=0x9f => HIGH[(b - 0x80) as usize],
        _ => b as char,
    }).collect()
}

fn cp1251(bytes: &[u8]) -> String {
    const HIGH: [char; 64] = [
        'Ђ', 'Ѓ', '‚', 'ѓ', '„', '…', '†', '‡', '€', '‰', 'Љ', '‹', 'Њ', 'Ќ', 'Ћ', 'Џ',
        'ђ', '‘', '’', '“', '”', '•', '–', '—', '\u{98}', '™', 'љ', '›', 'њ', 'ќ', 'ћ', 'џ',
        '\u{a0}', 'Ў', 'ў', 'Ј', '¤', 'Ґ', '¦', '§', 'Ё', '©', 'Є', '«', '¬', '\u{ad}', '®', 'Ї',
        '°', '±', 'І', 'і', 'ґ', 'µ', '¶', '·', 'ё', '№', 'є', '»', 'ј', 'Ѕ', 'ѕ', 'ї',
    ];
    bytes.iter().map(|&b| match b {
        0x80..=0xbf => HIGH[(b - 0x80) as usize],
        0xc0..=0xff => char::from_u32(0x410 + (b - 0xc0) as u32).unwrap_or('�'),
        _ => b as char,
    }).collect()
}

/// Decode bytes in a declared legacy encoding (FB2/RTF codepages).
pub fn decode_declared(bytes: &[u8], encoding: &str) -> String {
    let enc = encoding.to_ascii_lowercase();
    if enc.contains("1251") { return cp1251(bytes); }
    if enc.contains("1252") || enc.contains("8859-1") || enc.contains("latin1") {
        return cp1252(bytes);
    }
    if enc.contains("8859-5") {
        return bytes.iter().map(|&b| match b {
            0xb0..=0xff => char::from_u32(0x400 + (b - 0xb0) as u32).unwrap_or('�'),
            _ => b as char,
        }).collect();
    }
    decode_text(bytes).unwrap_or_else(|_| cp1252(bytes))
}

pub fn decode_text(bytes: &[u8]) -> Result<String, String> {
    if bytes.starts_with(&[0xef, 0xbb, 0xbf]) {
        return Ok(String::from_utf8_lossy(&bytes[3..]).into_owned());
    }
    // UTF-32 BOMs must be checked before UTF-16 (FF FE 00 00 shares a prefix).
    if bytes.starts_with(&[0xff, 0xfe, 0, 0]) || bytes.starts_with(&[0, 0, 0xfe, 0xff]) {
        let le = bytes[0] == 0xff;
        return Ok(bytes[4..].as_chunks::<4>().0.iter().filter_map(|c| {
            let n = if le { u32::from_le_bytes([c[0], c[1], c[2], c[3]]) }
                else { u32::from_be_bytes([c[0], c[1], c[2], c[3]]) };
            char::from_u32(n)
        }).collect());
    }
    if bytes.starts_with(&[0xff, 0xfe]) || bytes.starts_with(&[0xfe, 0xff]) {
        let le = bytes[0] == 0xff;
        let units: Vec<u16> = bytes[2..].as_chunks::<2>().0.iter()
            .map(|c| if le { u16::from_le_bytes([c[0], c[1]]) } else { u16::from_be_bytes([c[0], c[1]]) })
            .collect();
        return Ok(String::from_utf16_lossy(&units));
    }
    let sample = &bytes[..bytes.len().min(4096)];
    let odd_nul = sample.iter().enumerate().filter(|(i, b)| i % 2 == 1 && **b == 0).count();
    let even_nul = sample.iter().enumerate().filter(|(i, b)| i % 2 == 0 && **b == 0).count();
    if odd_nul > sample.len() / 8 && even_nul == 0 || even_nul > sample.len() / 8 && odd_nul == 0 {
        let le = odd_nul > 0;
        let units: Vec<u16> = bytes.as_chunks::<2>().0.iter()
            .map(|c| if le { u16::from_le_bytes([c[0], c[1]]) } else { u16::from_be_bytes([c[0], c[1]]) })
            .collect();
        return Ok(String::from_utf16_lossy(&units));
    }
    if bytes.contains(&0) {
        return Err("That text file contains binary data, so it was not read.".into());
    }
    Ok(match std::str::from_utf8(bytes) {
        Ok(s) => s.to_string(),
        Err(_) => cp1252(bytes),
    })
}

fn split_chapters(text: &str) -> Vec<(String, String)> {
    let mut chapters = Vec::new();
    let mut title = "Main".to_string();
    let mut buf: Vec<&str> = Vec::new();
    for line in text.lines() {
        let trimmed = line.trim();
        let lower = trimmed.to_ascii_lowercase();
        let heading = trimmed.len() < 120 && (trimmed.starts_with("# ")
            || ["chapter ", "part ", "book "].iter().any(|p| lower.starts_with(p)
                && lower[p.len()..].chars().next().is_some_and(|c| c.is_ascii_digit())));
        if heading {
            if buf.iter().any(|l| !l.trim().is_empty()) {
                chapters.push((title.clone(), buf.join("\n")));
            }
            buf.clear();
            title = trimmed.trim_start_matches('#').trim().to_string();
        } else {
            buf.push(line);
        }
    }
    if buf.iter().any(|l| !l.trim().is_empty()) {
        chapters.push((title, buf.join("\n")));
    }
    if chapters.len() > 1 && chapters[0].0 == "Main"
        && chapters[0].1.lines().filter(|l| !l.trim().is_empty()).count() <= 1 {
        chapters.remove(0);
    }
    if chapters.is_empty() { vec![("Main".into(), text.to_string())] } else { chapters }
}

pub fn parse_txt(bytes: &[u8]) -> Result<Parsed, String> {
    let text = decode_text(bytes)?.replace('\0', "");
    let title = text.lines().map(str::trim).find(|l| !l.is_empty() && l.len() < 120)
        .map(str::to_string);
    finish(title, vec![], split_chapters(&text))
}

pub fn parse_rtf(bytes: &[u8]) -> Result<Parsed, String> {
    let raw = cp1252(bytes);
    if !raw.trim_start().starts_with("{\\rtf") {
        return Err("That file is not really RTF, so it was not read.".into());
    }
    let meta = |key: &str| -> Option<String> {
        let at = raw.find(&format!("\\{key} "))? + key.len() + 2;
        let rest = &raw[at..];
        let end = rest.find(['{', '}', '\\', '\n', '\r']).unwrap_or(rest.len());
        Some(rest[..end].trim().to_string()).filter(|s| !s.is_empty())
    };
    const SKIP: &[&str] = &["fonttbl", "colortbl", "stylesheet", "info", "pict", "object",
        "header", "footer", "footnote", "annotation", "generator", "themedata",
        "colorschememapping", "latentstyles", "datastore"];
    let codepage = raw.find("\\ansicpg").and_then(|at| {
        let digits: String = raw[at + 8..].chars().take_while(|c| c.is_ascii_digit()).collect();
        digits.parse::<u32>().ok()
    }).unwrap_or(1252);
    let legacy = |byte: u8| -> String {
        decode_declared(&[byte], &format!("windows-{codepage}"))
    };
    let chars: Vec<char> = raw.chars().collect();
    let mut out = String::new();
    let mut stack: Vec<(bool, usize)> = Vec::new();
    let (mut skip, mut uc_skip, mut pending) = (false, 1usize, 0usize);
    let mut pending_high: Option<u32> = None;
    let mut i = 0;
    while i < chars.len() {
        match chars[i] {
            '{' => { stack.push((skip, uc_skip)); i += 1; }
            '}' => { let (s, u) = stack.pop().unwrap_or((false, 1)); skip = s; uc_skip = u; i += 1; }
            '\\' => {
                let rest: String = chars[i + 1..].iter().take(24).collect();
                if rest.starts_with('\'') && rest.len() >= 3 {
                    if let Ok(byte) = u8::from_str_radix(&rest[1..3], 16) {
                        if !skip && pending == 0 { out.push_str(&legacy(byte)); }
                        else if pending > 0 { pending = pending.saturating_sub(1); }
                    }
                    i += 4;
                    continue;
                }
                let word_len = rest.chars().take_while(|c| c.is_ascii_alphabetic()).count();
                if word_len > 0 {
                    let word = &rest[..word_len];
                    let mut j = word_len;
                    let sign = if rest[j..].starts_with('-') { j += 1; -1i64 } else { 1 };
                    let digits: String = rest[j..].chars().take_while(|c| c.is_ascii_digit()).collect();
                    j += digits.len();
                    if rest[j..].starts_with(' ') { j += 1; }
                    let arg: i64 = sign * digits.parse::<i64>().unwrap_or(0);
                    i += 1 + j;
                    if SKIP.contains(&word) { skip = true; continue; }
                    if skip { continue; }
                    match word {
                        "par" | "sect" | "page" => out.push_str("\n\n"),
                        "line" => out.push('\n'),
                        "tab" => out.push('\t'),
                        "uc" => uc_skip = arg.max(0) as usize,
                        "u" => {
                            let n = if arg < 0 { arg + 65536 } else { arg };
                            // Combine UTF-16 surrogate pairs (astral chars).
                            if (0xd800..0xdc00).contains(&n) {
                                pending_high = Some(n as u32);
                            } else if (0xdc00..0xe000).contains(&n) {
                                if let Some(high) = pending_high.take() {
                                    let c = 0x10000 + ((high - 0xd800) << 10) + (n as u32 - 0xdc00);
                                    if let Some(c) = char::from_u32(c) { out.push(c); }
                                }
                            } else {
                                pending_high = None;
                                if let Some(c) = u32::try_from(n).ok().and_then(char::from_u32) { out.push(c); }
                            }
                            pending = uc_skip;
                        }
                        _ => {}
                    }
                    continue;
                }
                let sym = chars.get(i + 1).copied().unwrap_or(' ');
                if sym == '*' { skip = true; }
                else if !skip && matches!(sym, '{' | '}' | '\\') { out.push(sym); }
                else if !skip && sym == '~' { out.push(' '); }
                i += 2;
            }
            c => {
                if !skip && c != '\r' && c != '\n' {
                    if pending > 0 { pending -= 1; } else { out.push(c); }
                }
                i += 1;
            }
        }
        if out.len() > MAX_TEXT { return Err("Document text exceeds 2 MB. Split it into smaller files.".into()); }
    }
    let text = out.split('\n').map(|l| l.split_whitespace().collect::<Vec<_>>().join(" "))
        .collect::<Vec<_>>().join("\n");
    finish(meta("title"), meta("author").into_iter().collect(), split_chapters(&text))
}

fn entities(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(at) = rest.find('&') {
        out.push_str(&rest[..at]);
        let tail = &rest[at..];
        match tail.find(';').filter(|e| *e < 12) {
            Some(end) => {
                let body = &tail[1..end];
                let decoded = match body {
                    "amp" => Some("&".into()), "lt" => Some("<".into()), "gt" => Some(">".into()),
                    "quot" => Some("\"".into()), "apos" => Some("'".into()), "nbsp" => Some(" ".into()),
                    _ if body.starts_with("#x") || body.starts_with("#X") =>
                        u32::from_str_radix(&body[2..], 16).ok().and_then(char::from_u32).map(String::from),
                    _ if body.starts_with('#') =>
                        body[1..].parse::<u32>().ok().and_then(char::from_u32).map(String::from),
                    _ => None,
                };
                match decoded {
                    Some(d) => { out.push_str(&d); rest = &tail[end + 1..]; }
                    None => { out.push('&'); rest = &tail[1..]; }
                }
            }
            None => { out.push('&'); rest = &tail[1..]; }
        }
    }
    out.push_str(rest);
    out
}

fn tag_text(xml: &str, tag: &str) -> Option<String> {
    let lower = xml.to_ascii_lowercase();
    let open = lower.find(&format!("<{tag}>")).or_else(|| lower.find(&format!("<{tag} ")))?;
    let start = lower[open..].find('>')? + open + 1;
    let end = lower[start..].find(&format!("</{tag}>"))? + start;
    let inner = &xml[start..end];
    let mut text = String::new();
    let mut in_tag = false;
    for c in inner.chars() {
        match c { '<' => in_tag = true, '>' => { in_tag = false; text.push(' '); }
            _ if !in_tag => text.push(c), _ => {} }
    }
    Some(entities(&text).split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|s| !s.is_empty())
}

pub fn parse_fb2(bytes: &[u8]) -> Result<Parsed, String> {
    let mut xml = decode_text(bytes)?;
    if let Some(at) = xml.to_ascii_lowercase().find("encoding=") {
        let rest = &xml[at + 9..];
        let quote = rest.chars().next().unwrap_or('"');
        if let Some(end) = rest[1..].find(quote) {
            let encoding = rest[1..1 + end].to_string();
            if !encoding.to_ascii_lowercase().contains("utf") {
                xml = decode_declared(bytes, &encoding);
            }
        }
    }
    let lower = xml.to_ascii_lowercase();
    if lower.contains("<!entity") || (lower.contains("<!doctype")
        && (lower.contains("system") || lower.contains("public") || lower.contains('['))) {
        return Err("This FB2 book declares external XML entities, so it was not read.".into());
    }
    if !lower.contains("<fictionbook") {
        return Err("That file is not really FB2, so it was not read.".into());
    }
    let title = tag_text(&xml, "book-title");
    let mut authors = Vec::new();
    let mut rest = xml.as_str();
    while let Some(at) = rest.to_ascii_lowercase().find("<author>") {
        let tail = &rest[at + 8..];
        let Some(end) = tail.to_ascii_lowercase().find("</author>") else { break };
        let block = &tail[..end];
        let name = ["first-name", "middle-name", "last-name"].iter()
            .filter_map(|t| tag_text(block, t)).collect::<Vec<_>>().join(" ");
        let name = if name.is_empty() { tag_text(block, "nickname").unwrap_or_default() } else { name };
        if !name.is_empty() { authors.push(name); }
        if authors.len() >= 10 { break; }
        rest = &tail[end + 9..];
    }
    let body_start = lower.find("<body").and_then(|at| lower[at..].find('>').map(|e| at + e + 1)).unwrap_or(0);
    let body_end = lower.rfind("</body>").unwrap_or(xml.len());
    let body = &xml[body_start..body_end.max(body_start)];
    // Token walk with a section stack; chapters keep document order.
    struct Frame { title: String, paras: Vec<String>, seq: usize }
    let mut stack = vec![Frame { title: "Main".into(), paras: vec![], seq: 0 }];
    let mut ordered: Vec<(usize, (String, String))> = Vec::new();
    let (mut seq, mut skip, mut mode) = (0usize, 0i32, "");
    let mut buf = String::new();
    let mut rest = body;
    while !rest.is_empty() {
        if let Some(stripped) = rest.strip_prefix('<') {
            let Some(end) = stripped.find('>') else { break };
            let tag_raw = &stripped[..end];
            rest = &stripped[end + 1..];
            let closing = tag_raw.starts_with('/');
            let tag = tag_raw.trim_start_matches('/').split_whitespace().next()
                .unwrap_or("").trim_end_matches('/').to_ascii_lowercase();
            match tag.as_str() {
                "binary" | "image" => skip += if closing { -1 } else { 1 },
                _ if skip > 0 => {}
                "section" if !closing => { seq += 1; stack.push(Frame { title: String::new(), paras: vec![], seq }); }
                "section" => {
                    if let Some(frame) = stack.pop() {
                        if !frame.paras.is_empty() {
                            let title = if frame.title.is_empty() { format!("Chapter {}", frame.seq) } else { frame.title };
                            ordered.push((frame.seq, (title, frame.paras.join("\n\n"))));
                        }
                    }
                }
                "title" | "subtitle" if !closing => { mode = "title"; buf.clear(); }
                "title" | "subtitle" => {
                    if mode == "title" && !buf.trim().is_empty() {
                        if let Some(top) = stack.last_mut() {
                            top.title = buf.split_whitespace().collect::<Vec<_>>().join(" ");
                        }
                    }
                    mode = "";
                }
                "p" | "v" | "text-author" if !closing && mode != "title" => { mode = "p"; buf.clear(); }
                "p" | "v" | "text-author" if mode == "p" => {
                    if !buf.trim().is_empty() {
                        if let Some(top) = stack.last_mut() {
                            top.paras.push(buf.split_whitespace().collect::<Vec<_>>().join(" "));
                        }
                    }
                    mode = "";
                }
                _ => {}
            }
        } else {
            let end = rest.find('<').unwrap_or(rest.len());
            if skip == 0 && !mode.is_empty() { buf.push_str(&entities(&rest[..end])); }
            rest = &rest[end..];
        }
    }
    ordered.sort_by_key(|(seq, _)| *seq);
    let mut chapters: Vec<(String, String)> = ordered.into_iter().map(|(_, c)| c).collect();
    if chapters.is_empty() {
        if let Some(root) = stack.into_iter().next() {
            if !root.paras.is_empty() { chapters.push((root.title, root.paras.join("\n\n"))); }
        }
    }
    finish(title, authors, chapters)
}

fn palmdoc(data: &[u8]) -> Result<Vec<u8>, String> {
    let mut out: Vec<u8> = Vec::new();
    let mut i = 0;
    while i < data.len() {
        let b = data[i];
        i += 1;
        match b {
            0 => out.push(0),
            1..=8 => {
                let take = (b as usize).min(data.len() - i);
                out.extend_from_slice(&data[i..i + take]);
                i += take;
            }
            0x09..=0x7f => out.push(b),
            0x80..=0xbf => {
                if i >= data.len() { break; }
                let pair = ((b as usize) << 8) | data[i] as usize;
                i += 1;
                let distance = (pair >> 3) & 0x7ff;
                let length = (pair & 7) + 3;
                if distance == 0 || distance > out.len() {
                    return Err("This MOBI book is damaged, so it was not read.".into());
                }
                for _ in 0..length {
                    let byte = out[out.len() - distance];
                    out.push(byte);
                }
            }
            _ => { out.push(b' '); out.push(b ^ 0x80); }
        }
        if out.len() > MAX_TEXT * 2 {
            return Err("This MOBI book expands beyond the safe limit.".into());
        }
    }
    Ok(out)
}

fn html_text(html: &str) -> String {
    let lower = html.to_ascii_lowercase();
    let mut cleaned = String::with_capacity(html.len());
    let mut rest = html;
    let mut rest_lower = lower.as_str();
    loop {
        let next = ["script", "style", "nav", "header", "footer", "aside", "form",
            "button", "select", "textarea", "iframe", "noscript", "svg", "head"]
            .iter()
            .filter_map(|tag| rest_lower.find(&format!("<{tag}"))
                .map(|at| (at, format!("</{tag}>"))))
            .min_by_key(|(at, _)| *at);
        match next {
            Some((at, close)) => {
                cleaned.push_str(&rest[..at]);
                cleaned.push(' ');
                match rest_lower[at..].find(close.as_str()) {
                    Some(end) => { rest = &rest[at + end + close.len()..]; rest_lower = &rest_lower[at + end + close.len()..]; }
                    None => break,
                }
            }
            None => { cleaned.push_str(rest); break; }
        }
    }
    let mut text = String::new();
    let mut in_tag = false;
    let mut tag = String::new();
    for c in cleaned.chars() {
        match c {
            '<' => { in_tag = true; tag.clear(); }
            '>' => {
                in_tag = false;
                let t = tag.trim_start_matches('/').split_whitespace().next().unwrap_or("");
                if matches!(t, "p" | "div" | "li" | "h1" | "h2" | "h3" | "blockquote" | "br") {
                    text.push_str("\n\n");
                } else { text.push(' '); }
            }
            _ if in_tag => tag.push(c.to_ascii_lowercase()),
            _ => text.push(c),
        }
    }
    entities(&text).lines().map(|l| l.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|l| !l.is_empty()).collect::<Vec<_>>().join("\n\n")
}

// ── KF8 (AZW3): skeleton + fragment INDX reconstruction, FDST flows ──────
// Mirror of shared/domain/document-intake.ts. A genuine AZW3 stores each
// XHTML file as a skeleton in flow 0 with fragments inserted at recorded
// positions; reading the raw flow alone silently drops the fragments, so
// the book is rebuilt from its indexes or refused honestly.
struct IndxEntry {
    key: String,
    values: std::collections::HashMap<usize, Vec<usize>>,
}

fn read_vwi(bytes: &[u8], mut pos: usize, end: usize) -> Result<(usize, usize), String> {
    let mut value = 0usize;
    for _ in 0..5 {
        if pos >= end { break; }
        let b = bytes[pos];
        pos += 1;
        value = value * 128 + (b & 0x7f) as usize;
        if b & 0x80 != 0 { return Ok((value, pos)); }
    }
    Err("This AZW3 book is damaged (bad index integer), so it was not read.".into())
}

fn parse_indx(bytes: &[u8], offsets: &[usize], base: usize, index_record: usize)
    -> Result<Option<Vec<IndxEntry>>, String> {
    let count = offsets.len();
    let record = |i: usize| &bytes[offsets[i]..if i + 1 < count { offsets[i + 1] } else { bytes.len() }];
    let u16be = |b: &[u8], o: usize| u16::from_be_bytes([b[o], b[o + 1]]) as usize;
    let u32be = |b: &[u8], o: usize| u32::from_be_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]) as usize;
    if index_record == 0xffff_ffff || base + index_record >= count {
        return Ok(None);
    }
    let meta = record(base + index_record);
    if meta.len() < 192 || &meta[0..4] != b"INDX" { return Ok(None); }
    let header_len = u32be(meta, 4);
    let entry_records = u32be(meta, 24);
    let total_entries = u32be(meta, 36);
    let mut tagx_start = if meta.len() >= 184 { u32be(meta, 180) } else { 0 };
    if tagx_start == 0 || tagx_start + 12 > meta.len() { tagx_start = header_len; }
    if tagx_start + 12 > meta.len() || &meta[tagx_start..tagx_start + 4] != b"TAGX" {
        return Ok(None);
    }
    let tagx_len = u32be(meta, tagx_start + 4);
    let control_bytes = u32be(meta, tagx_start + 8);
    if control_bytes == 0 || control_bytes > 8 || tagx_len < 12
        || tagx_start + tagx_len > meta.len() {
        return Ok(None);
    }
    let mut tags: Vec<(usize, usize, u8, u8)> = Vec::new();
    let mut at = tagx_start + 12;
    while at + 4 <= tagx_start + tagx_len {
        tags.push((meta[at] as usize, meta[at + 1] as usize, meta[at + 2], meta[at + 3]));
        at += 4;
    }
    if tags.is_empty() || entry_records > 1000 || total_entries > 100_000 {
        return Ok(None);
    }
    let mut entries: Vec<IndxEntry> = Vec::new();
    for r in 1..=entry_records {
        if base + index_record + r >= count { return Ok(None); }
        let rec = record(base + index_record + r);
        if rec.len() < 192 || &rec[0..4] != b"INDX" { return Ok(None); }
        let idxt_start = u32be(rec, 20);
        let entry_count = u32be(rec, 24);
        if entry_count > 10_000 || idxt_start + 4 + entry_count * 2 > rec.len()
            || &rec[idxt_start..idxt_start + 4] != b"IDXT" {
            return Ok(None);
        }
        for e in 0..entry_count {
            let off = u16be(rec, idxt_start + 4 + e * 2);
            if off >= rec.len() { return Ok(None); }
            let key_end = off + 1 + rec[off] as usize;
            if key_end + control_bytes > rec.len() { return Ok(None); }
            let key = cp1252(&rec[off + 1..key_end]);
            let mut pos = key_end + control_bytes;
            let mut control_idx = 0usize;
            let mut values: std::collections::HashMap<usize, Vec<usize>> =
                std::collections::HashMap::new();
            for &(tag, per, mask, end) in &tags {
                if end != 0 { control_idx += 1; continue; }
                if control_idx >= control_bytes { break; }
                let masked = rec[key_end + control_idx] & mask;
                if masked == 0 { continue; }
                if masked == mask && mask & (mask - 1) != 0 {
                    let (byte_count, next) = read_vwi(rec, pos, rec.len())?;
                    pos = next;
                    let value_end = pos + byte_count;
                    if value_end > rec.len() { return Ok(None); }
                    let mut list = Vec::new();
                    while pos < value_end {
                        let (v, next) = read_vwi(rec, pos, value_end)?;
                        list.push(v);
                        pos = next;
                    }
                    values.insert(tag, list);
                    continue;
                }
                let mut shift = 0;
                let mut m = mask;
                while m != 0 && m & 1 == 0 { m >>= 1; shift += 1; }
                let groups = (masked >> shift) as usize;
                let mut vals = Vec::new();
                for _ in 0..groups * per {
                    let (v, next) = read_vwi(rec, pos, rec.len())?;
                    vals.push(v);
                    pos = next;
                }
                values.insert(tag, vals);
            }
            entries.push(IndxEntry { key, values });
            if entries.len() > 100_000 { return Ok(None); }
        }
    }
    Ok(Some(entries))
}

fn kf8_chapters(bytes: &[u8], offsets: &[usize], base: usize, flow: &[u8],
    fragment_index: usize, skeleton_index: usize, utf8: bool)
    -> Result<Vec<(String, String)>, String> {
    let skeletons = parse_indx(bytes, offsets, base, skeleton_index)?;
    let fragments = parse_indx(bytes, offsets, base, fragment_index)?;
    let (skeletons, fragments) = match (skeletons, fragments) {
        (Some(s), Some(f)) if !s.is_empty() => (s, f),
        _ => return Err("This AZW3 book is missing its KF8 skeleton/fragment index, so it cannot be rebuilt faithfully and was not read. A DRM-free EPUB copy will work.".into()),
    };
    if skeletons.len() > 1000 {
        return Err("This AZW3 book has too many parts to read safely.".into());
    }
    let mut frag_by_file: std::collections::HashMap<usize, Vec<&IndxEntry>> =
        std::collections::HashMap::new();
    for frag in &fragments {
        if let Some(file_no) = frag.values.get(&3).and_then(|v| v.first()) {
            frag_by_file.entry(*file_no).or_default().push(frag);
        }
    }
    let mut chapters: Vec<(String, String)> = Vec::new();
    let mut built_total = 0usize;
    for (file_no, skel) in skeletons.iter().enumerate() {
        let pair = skel.values.get(&6);
        let (start, len) = match pair {
            Some(v) if v.len() >= 2 => (v[0], v[1]),
            _ => return Err("This AZW3 book is damaged (skeleton outside the text), so it was not read.".into()),
        };
        if start + len > flow.len() {
            return Err("This AZW3 book is damaged (skeleton outside the text), so it was not read.".into());
        }
        // Rope of byte pieces: each fragment insertion splits one piece.
        let mut pieces: Vec<Vec<u8>> = vec![flow[start..start + len].to_vec()];
        let mut built_len = len;
        let (mut scan_idx, mut scan_acc, mut last_at) = (0usize, 0usize, 0usize);
        if let Some(mine) = frag_by_file.get(&file_no) {
            for frag in mine {
                let fp = frag.values.get(&6);
                let frag_start = start + len + fp.and_then(|v| v.first()).copied().unwrap_or(0);
                let frag_len = fp.and_then(|v| v.get(1)).copied().unwrap_or(0);
                let insert_pos: usize = frag.key.trim().parse().map_err(|_| {
                    "This AZW3 book is damaged (fragment outside the text), so it was not read.".to_string()
                })?;
                if frag_start + frag_len > flow.len() {
                    return Err("This AZW3 book is damaged (fragment outside the text), so it was not read.".into());
                }
                if insert_pos < start || insert_pos - start > built_len {
                    return Err("This AZW3 book is damaged (fragment insert position), so it was not read.".into());
                }
                let at = insert_pos - start;
                let frag_bytes = flow[frag_start..frag_start + frag_len].to_vec();
                if at < last_at { scan_idx = 0; scan_acc = 0; }
                let (mut acc, mut idx) = (scan_acc, scan_idx);
                while idx < pieces.len() && acc + pieces[idx].len() < at {
                    acc += pieces[idx].len();
                    idx += 1;
                }
                if idx >= pieces.len() {
                    pieces.push(frag_bytes);
                    scan_idx = idx;
                    scan_acc = acc;
                } else {
                    let cut = at - acc;
                    let piece = pieces[idx].clone();
                    pieces.splice(idx..=idx,
                        [piece[..cut].to_vec(), frag_bytes, piece[cut..].to_vec()]);
                    scan_idx = idx + 1;
                    scan_acc = at;
                }
                last_at = at;
                built_len += frag_len;
                built_total += frag_len;
                if built_total > MAX_TEXT * 2 {
                    return Err("This AZW3 book expands beyond the safe limit.".into());
                }
            }
        }
        let mut built: Vec<u8> = Vec::with_capacity(built_len);
        for piece in &pieces { built.extend_from_slice(piece); }
        let html = if utf8 { String::from_utf8_lossy(&built).into_owned() }
            else { cp1252(&built) };
        let text = html_text(&html);
        if text.is_empty() { continue; }
        let heading = ["h1", "h2", "h3", "title"].iter()
            .find_map(|t| tag_text(&html, t));
        chapters.push((heading.unwrap_or_else(|| format!("Chapter {}", chapters.len() + 1)), text));
    }
    Ok(chapters)
}

/// EXTH 121 in a MOBI6 record 0 names the BOUNDARY record of a dual
/// MOBI6+KF8 file; 0 when this part is not a dual MOBI6 half.
fn mobi_kf8_boundary(r0: &[u8]) -> usize {
    if r0.len() < 132 || &r0[16..20] != b"MOBI" { return 0; }
    let u32be = |o: usize| u32::from_be_bytes([r0[o], r0[o + 1], r0[o + 2], r0[o + 3]]) as usize;
    if u32be(36) >= 8 { return 0; }
    let exth_at = 16 + u32be(20);
    if u32be(128) & 0x40 == 0 || r0.len() <= exth_at + 12
        || &r0[exth_at..exth_at + 4] != b"EXTH" {
        return 0;
    }
    let end = r0.len().min(exth_at + u32be(exth_at + 4));
    let mut at = exth_at + 12;
    while at + 8 <= end {
        let (kind, len) = (u32be(at), u32be(at + 4));
        if len < 8 || at + len > end { break; }
        if kind == 121 && len >= 12 { return u32be(at + 8); }
        at += len;
    }
    0
}

fn parse_mobi_part(bytes: &[u8], offsets: &[usize], base: usize)
    -> Result<Parsed, String> {
    let count = offsets.len();
    let record = |i: usize| &bytes[offsets[i]..if i + 1 < count { offsets[i + 1] } else { bytes.len() }];
    let r0 = record(base);
    if r0.len() < 16 { return Err("This MOBI book is damaged, so it was not read.".into()); }
    let u16be = |o: usize| u16::from_be_bytes([r0[o], r0[o + 1]]) as usize;
    let u32be = |o: usize| u32::from_be_bytes([r0[o], r0[o + 1], r0[o + 2], r0[o + 3]]) as usize;
    let compression = u16be(0);
    let text_length = u32be(4);
    let text_records = u16be(8);
    // DRM/HUFF refusals come first and are never masked by any fallback.
    if u16be(12) != 0 {
        return Err("This MOBI book is DRM-protected, so it cannot be read here. Use a DRM-free copy.".into());
    }
    if compression == 17480 {
        return Err("This MOBI book uses HUFF/CDIC compression, which is not supported yet.".into());
    }
    if compression != 1 && compression != 2 {
        return Err(format!("This MOBI book uses unsupported compression ({compression})."));
    }
    if text_length > MAX_TEXT * 2 {
        return Err("This MOBI book has too much text. Split it first.".into());
    }
    let (mut title, mut authors, mut utf8, mut extra_flags) = (None, Vec::new(), false, 0usize);
    let mut file_version = 0usize;
    let (mut fdst_record, mut fdst_flows) = (0xffff_ffffusize, 0usize);
    let (mut fragment_index, mut skeleton_index) = (0xffff_ffffusize, 0xffff_ffffusize);
    if r0.len() >= 132 && &r0[16..20] == b"MOBI" {
        let header_len = u32be(20);
        utf8 = u32be(28) == 65001;
        file_version = u32be(36); // MOBI file version: >= 8 is KF8/AZW3
        let (name_off, name_len) = (u32be(84), u32be(88));
        if name_off + name_len <= r0.len() && name_len < 1000 {
            let raw = &r0[name_off..name_off + name_len];
            title = Some(if utf8 { String::from_utf8_lossy(raw).into_owned() } else { cp1252(raw) });
        }
        if header_len >= 228 && r0.len() >= 244 { extra_flags = u16be(242); }
        if r0.len() >= 256 {
            fdst_record = u32be(192);
            fdst_flows = u32be(196);
            fragment_index = u32be(248);
            skeleton_index = u32be(252);
        }
        let exth_at = 16 + header_len;
        if u32be(128) & 0x40 != 0 && r0.len() > exth_at + 12 && &r0[exth_at..exth_at + 4] == b"EXTH" {
            let end = r0.len().min(exth_at + u32be(exth_at + 4));
            let mut at = exth_at + 12;
            while at + 8 <= end {
                let (kind, len) = (u32be(at), u32be(at + 4));
                if len < 8 || at + len > end { break; }
                let raw = &r0[at + 8..at + len];
                let value = if utf8 { String::from_utf8_lossy(raw).into_owned() } else { cp1252(raw) };
                match kind {
                    100 if !value.trim().is_empty() => authors.push(value.trim().to_string()),
                    503 if !value.trim().is_empty() => title = Some(value.trim().to_string()),
                    _ => {}
                }
                at += len;
            }
        }
    }
    let mut joined: Vec<u8> = Vec::new();
    for i in 1..=text_records {
        if base + i >= count { break; }
        let mut data = record(base + i).to_vec();
        let mut end = data.len();
        for bit in (1..16).rev() {
            if extra_flags & (1 << bit) == 0 { continue; }
            let (mut size, mut shift, mut at) = (0usize, 0, end);
            while at > 0 && shift < 28 {
                at -= 1;
                size |= ((data[at] & 0x7f) as usize) << shift;
                shift += 7;
                if data[at] & 0x80 != 0 { break; }
            }
            end = end.checked_sub(size)
                .ok_or("This MOBI book is damaged, so it was not read.")?;
        }
        if extra_flags & 1 != 0 {
            if end == 0 { return Err("This MOBI book is damaged, so it was not read.".into()); }
            end = end.checked_sub((data[end - 1] & 3) as usize + 1)
                .ok_or("This MOBI book is damaged, so it was not read.")?;
        }
        data.truncate(end);
        let plain = if compression == 2 { palmdoc(&data)? } else { data };
        joined.extend_from_slice(&plain);
        if joined.len() > MAX_TEXT * 2 {
            return Err("This MOBI book has too much text. Split it first.".into());
        }
    }
    joined.truncate(text_length.min(joined.len()));
    if file_version >= 8 {
        // KF8: flow 0 is the XHTML; later FDST flows are CSS/SVG.
        let mut flow: &[u8] = &joined;
        if fdst_flows > 1 && fdst_record != 0xffff_ffff && base + fdst_record < count {
            let fdst = record(base + fdst_record);
            if fdst.len() >= 20 && &fdst[0..4] == b"FDST" {
                let fu32 = |o: usize| u32::from_be_bytes(
                    [fdst[o], fdst[o + 1], fdst[o + 2], fdst[o + 3]]) as usize;
                let (flow_start, flow_end) = (fu32(12), fu32(16));
                if flow_start <= flow_end && flow_end <= joined.len() {
                    flow = &joined[flow_start..flow_end];
                }
            }
        }
        let chapters = kf8_chapters(bytes, offsets, base, flow,
            fragment_index, skeleton_index, utf8)?;
        return finish(title, authors, chapters);
    }
    let html = if utf8 { String::from_utf8_lossy(&joined).into_owned() } else { cp1252(&joined) };
    let lower = html.to_ascii_lowercase();
    let mut chapters = Vec::new();
    let mut start = 0;
    loop {
        let next = lower[start..].find("<mbp:pagebreak").map(|at| start + at);
        let part = &html[start..next.unwrap_or(html.len())];
        let text = html_text(part);
        if !text.is_empty() {
            let heading = ["h1", "h2", "h3"].iter().find_map(|t| tag_text(part, t));
            chapters.push((heading.unwrap_or_else(|| format!("Chapter {}", chapters.len() + 1)), text));
        }
        match next {
            Some(at) => {
                start = lower[at..].find('>').map(|e| at + e + 1).unwrap_or(html.len());
            }
            None => break,
        }
    }
    finish(title, authors, chapters)
}

pub fn parse_mobi(bytes: &[u8]) -> Result<Parsed, String> {
    let u16be = |o: usize| u16::from_be_bytes([bytes[o], bytes[o + 1]]) as usize;
    let u32be = |o: usize| u32::from_be_bytes([bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]]) as usize;
    if bytes.len() >= 4 && &bytes[0..4] == b"CONT" {
        return Err("This is a KFX/DRM Kindle book, so it cannot be read here. Use a DRM-free MOBI, AZW3 or EPUB copy.".into());
    }
    if bytes.len() < 78 || !matches!(&bytes[60..68], b"BOOKMOBI" | b"TEXtREAd") {
        return Err("That file is not really MOBI/AZW3/PRC, so it was not read.".into());
    }
    let count = u16be(76);
    if count == 0 || count > 10000 || 78 + count * 8 > bytes.len() {
        return Err("This MOBI book is damaged, so it was not read.".into());
    }
    let offsets: Vec<usize> = (0..count).map(|i| u32be(78 + i * 8)).collect();
    // Monotonic, in-bounds offsets only: a crafted table must never panic.
    if offsets.iter().any(|o| *o < 78 + count * 8 || *o > bytes.len())
        || offsets.windows(2).any(|pair| pair[1] < pair[0]) {
        return Err("This MOBI book is damaged, so it was not read.".into());
    }
    let record = |i: usize| &bytes[offsets[i]..if i + 1 < count { offsets[i + 1] } else { bytes.len() }];
    // Dual MOBI6+KF8: prefer the KF8 half after the BOUNDARY record;
    // a damaged KF8 half falls back to MOBI6, DRM/HUFF never masked.
    let boundary = mobi_kf8_boundary(record(0));
    if boundary > 0 && boundary + 1 < count && record(boundary).starts_with(b"BOUNDARY") {
        let kf8_r0 = record(boundary + 1);
        if kf8_r0.len() >= 40 && &kf8_r0[16..20] == b"MOBI"
            && u32::from_be_bytes([kf8_r0[36], kf8_r0[37], kf8_r0[38], kf8_r0[39]]) >= 8 {
            match parse_mobi_part(bytes, &offsets, boundary + 1) {
                Ok(parsed) => return Ok(parsed),
                Err(err) if err.contains("DRM-protected") || err.contains("HUFF/CDIC") => {
                    return Err(err);
                }
                Err(_) => {} // damaged KF8 half: fall through to MOBI6
            }
        }
    }
    parse_mobi_part(bytes, &offsets, 0)
}

pub fn parse(ext: &str, bytes: &[u8]) -> Result<Parsed, String> {
    match ext {
        "mobi" | "azw3" | "azw" | "prc" => parse_mobi(bytes),
        "rtf" => parse_rtf(bytes),
        "fb2" => parse_fb2(bytes),
        "html" | "htm" | "anfhtml" => parse_html(bytes),
        "md" | "markdown" => parse_markdown(bytes),
        "djvu" => parse_djvu(bytes),
        "m4b" | "mp3" | "m4a" | "ogg" | "opus" | "wav" | "flac" => parse_audio(ext, bytes),
        "jpg" | "jpeg" | "png" | "webp" => parse_image_meta(ext, bytes),
        _ => parse_txt(bytes),
    }
}


// ── HTML / Markdown / DjVu / audio / image metadata (chat-ask mirror) ──────
pub fn parse_html(bytes: &[u8]) -> Result<Parsed, String> {
    let html = decode_text(bytes)?;
    let lower = html.to_ascii_lowercase();
    if !["<html", "<body", "<head", "<p", "<div", "<article", "<section", "<h1"]
        .iter().any(|t| lower.contains(t)) {
        return Err("That file is not really HTML, so it was not read.".into());
    }
    let title = tag_text(&html, "title");
    let mut authors = Vec::new();
    if let Some(at) = lower.find("name=\"author\"").or_else(|| lower.find("name='author'")) {
        let tail = &html[at..];
        if let Some(c) = tail.to_ascii_lowercase().find("content=") {
            let rest = &tail[c + 8..];
            let quote = rest.chars().next().unwrap_or('"');
            if let Some(end) = rest[1..].find(quote) {
                let author = entities(&rest[1..1 + end]).trim().to_string();
                if !author.is_empty() { authors.push(author); }
            }
        }
    }
    let body = match (lower.find("<body"), lower.rfind("</body>")) {
        (Some(start), Some(end)) => {
            let open_end = lower[start..].find('>').map(|e| start + e + 1).unwrap_or(start);
            &html[open_end..end.max(open_end)]
        }
        _ => html.as_str(),
    };
    // Split on h1-h3 headings, in order.
    let body_lower = body.to_ascii_lowercase();
    let mut cuts: Vec<usize> = vec![0];
    for tag in ["<h1", "<h2", "<h3"] {
        let mut at = 0;
        while let Some(found) = body_lower[at..].find(tag) {
            cuts.push(at + found);
            at += found + 3;
        }
    }
    cuts.sort_unstable();
    cuts.dedup();
    let mut chapters = Vec::new();
    for (i, start) in cuts.iter().enumerate() {
        let end = cuts.get(i + 1).copied().unwrap_or(body.len());
        let part = &body[*start..end];
        let text = html_text(part);
        if text.is_empty() { continue; }
        let heading = ["h1", "h2", "h3"].iter().find_map(|t| tag_text(part, t));
        chapters.push((heading.unwrap_or_else(|| "Main".into()), text));
    }
    finish(title, authors, chapters)
}

pub fn parse_markdown(bytes: &[u8]) -> Result<Parsed, String> {
    let raw = decode_text(bytes)?.replace('\0', "");
    let (mut title, mut authors, mut text) = (None, Vec::new(), raw.as_str());
    if let Some(rest) = raw.strip_prefix("---\n").or_else(|| raw.strip_prefix("---\r\n")) {
        if let Some(end) = rest.find("\n---") {
            for line in rest[..end].lines() {
                if let Some(value) = line.strip_prefix("title:") {
                    title = Some(value.trim().trim_matches(['"', '\'']).to_string());
                }
                if let Some(value) = line.strip_prefix("author:") {
                    authors.push(value.trim().trim_matches(['"', '\'']).to_string());
                }
            }
            text = &rest[end + 4..];
        }
    }
    if title.is_none() {
        title = text.lines().find_map(|l| l.strip_prefix("# ").map(|t| t.trim().to_string()));
    }
    finish(title, authors, split_chapters(text))
}

pub fn parse_djvu(bytes: &[u8]) -> Result<Parsed, String> {
    if bytes.len() < 16 || &bytes[0..4] != b"AT&T" || &bytes[4..8] != b"FORM"
        || !matches!(&bytes[12..16], b"DJVU" | b"DJVM" | b"DJVI") {
        return Err("That file is not really DjVu, so it was not read.".into());
    }
    let u32be = |o: usize| u32::from_be_bytes([bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]]) as usize;
    struct DjvuState {
        width: usize, height: usize, pages: usize,
        title: Option<String>, authors: Vec<String>, texts: Vec<String>,
    }
    fn walk(bytes: &[u8], start: usize, end: usize, depth: usize, state: &mut DjvuState) {
        let u32be = |o: usize| u32::from_be_bytes([bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]]) as usize;
        let mut at = start;
        while at + 8 <= end && at + 8 <= bytes.len() {
            let id = &bytes[at..at + 4];
            let size = u32be(at + 4);
            let body = at + 8;
            if size > bytes.len() || body + size > bytes.len() + 1 { break; }
            let body_end = (body + size).min(bytes.len());
            if id == b"FORM" && depth < 4 {
                if &bytes[body..body + 4.min(size)] == b"DJVU" { state.pages += 1; }
                walk(bytes, body + 4, body_end, depth + 1, state);
            } else if id == b"INFO" && size >= 10 {
                state.width = u16::from_be_bytes([bytes[body], bytes[body + 1]]) as usize;
                state.height = u16::from_be_bytes([bytes[body + 2], bytes[body + 3]]) as usize;
            } else if id == b"TXTa" {
                let raw = cp1252(&bytes[body..body_end]);
                let runs: Vec<&str> = raw.split(|c: char| !(c.is_ascii_graphic() || c == ' '))
                    .filter(|r| r.trim().len() >= 4).collect();
                let text = runs.join(" ").split_whitespace().collect::<Vec<_>>().join(" ");
                if !text.is_empty() { state.texts.push(text); }
            } else if id == b"ANTa" {
                let raw = cp1252(&bytes[body..body_end]);
                for (key, slot) in [("(title \"", 0), ("(author \"", 1)] {
                    if let Some(at) = raw.find(key) {
                        if let Some(end) = raw[at + key.len()..].find('"') {
                            let value = raw[at + key.len()..at + key.len() + end].to_string();
                            if slot == 0 { state.title = Some(value); } else { state.authors.push(value); }
                        }
                    }
                }
            }
            at = body + size + (size % 2);
        }
    }
    let mut state = DjvuState {
        width: 0, height: 0, pages: 0, title: None, authors: Vec::new(), texts: Vec::new(),
    };
    walk(bytes, 4, bytes.len(), 0, &mut state);
    let DjvuState { width, height, mut pages, title, authors, texts } = state;
    if pages == 0 { pages = 1; }
    let _ = u32be;
    let text = if texts.join("").trim().is_empty() {
        format!("DjVu document, {pages} page{}{}. No plain text layer was extracted, so there is no text to ask about yet. Metadata only; no OCR run.",
            if pages == 1 { "" } else { "s" },
            if width > 0 { format!(", {width}×{height}") } else { String::new() })
    } else { texts.join("\n\n") };
    finish(title, authors, vec![("DjVu".into(), text)])
}

fn format_duration(seconds: f64) -> String {
    let total = seconds.round() as u64;
    if total >= 3600 { format!("{}h {:02}m", total / 3600, (total % 3600) / 60) }
    else { format!("{}m {:02}s", total / 60, total % 60) }
}

struct AudioMeta {
    title: Option<String>, authors: Vec<String>, album: Option<String>,
    duration: Option<f64>, chapters: Vec<(String, String)>,
}
impl AudioMeta {
    fn new() -> Self {
        AudioMeta { title: None, authors: vec![], album: None, duration: None, chapters: vec![] }
    }
    fn finish(self, format: &str) -> Result<Parsed, String> {
        let mut lines = vec![format!("Title: {}", self.title.clone().unwrap_or_default())];
        if !self.authors.is_empty() { lines.push(format!("Artist/Author: {}", self.authors.join(", "))); }
        if let Some(album) = &self.album { lines.push(format!("Album: {album}")); }
        if let Some(duration) = self.duration {
            lines.push(format!("Duration: {}", format_duration(duration)));
        }
        if self.chapters.len() > 1 {
            lines.push(format!("Chapters:\n{}", self.chapters.iter()
                .map(|(t, _)| format!("- {t}")).collect::<Vec<_>>().join("\n")));
        }
        lines.push("Audio itself stays on this device. No transcript is included; transcription runs only through the local transcription engine when it is installed. Metadata/chapters only; no transcript yet.".into());
        let _ = format;
        let chapters = if self.chapters.len() > 1 {
            let mut chapters = self.chapters;
            chapters[0].1 = lines.join("\n");
            chapters
        } else {
            vec![("Audio".into(), lines.join("\n"))]
        };
        finish(self.title, self.authors, chapters)
    }
}

fn audio_id3(bytes: &[u8]) -> AudioMeta {
    let mut meta = AudioMeta::new();
    if bytes.len() < 10 || &bytes[0..3] != b"ID3" { return meta; }
    let major = bytes[3];
    let size = (((bytes[6] & 0x7f) as usize) << 21) | (((bytes[7] & 0x7f) as usize) << 14)
        | (((bytes[8] & 0x7f) as usize) << 7) | (bytes[9] & 0x7f) as usize;
    let end = (10 + size).min(bytes.len());
    let decode = |data: &[u8]| -> String {
        if data.is_empty() { return String::new(); }
        let body = &data[1..];
        let text = match data[0] {
            1 | 2 => {
                let units: Vec<u16> = body.as_chunks::<2>().0.iter()
                    .map(|c| if data[0] == 1 { u16::from_le_bytes([c[0], c[1]]) }
                        else { u16::from_be_bytes([c[0], c[1]]) }).collect();
                String::from_utf16_lossy(&units)
            }
            3 => String::from_utf8_lossy(body).into_owned(),
            _ => cp1252(body),
        };
        text.replace('\0', "").trim().to_string()
    };
    let mut at = 10;
    while at + 10 <= end {
        let id = &bytes[at..at + 4];
        if !id.iter().all(|b| b.is_ascii_alphanumeric()) { break; }
        let frame_size = if major == 4 {
            (((bytes[at + 4] & 0x7f) as usize) << 21) | (((bytes[at + 5] & 0x7f) as usize) << 14)
                | (((bytes[at + 6] & 0x7f) as usize) << 7) | (bytes[at + 7] & 0x7f) as usize
        } else {
            u32::from_be_bytes([bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]]) as usize
        };
        if frame_size == 0 || at + 10 + frame_size > end + 10 { break; }
        let data = &bytes[at + 10..(at + 10 + frame_size).min(end)];
        match id {
            b"TIT2" => meta.title = Some(decode(data)),
            b"TPE1" | b"TPE2" => meta.authors = vec![decode(data)],
            b"TALB" => meta.album = Some(decode(data)),
            b"TLEN" => meta.duration = decode(data).parse::<f64>().ok().map(|ms| ms / 1000.0),
            b"CHAP" => {
                if let Some(nul) = data.iter().position(|b| *b == 0) {
                    let p = nul + 1;
                    if p + 16 <= data.len() {
                        let start_ms = u32::from_be_bytes([data[p], data[p + 1], data[p + 2], data[p + 3]]);
                        let sub = &data[p + 16..];
                        let title = if sub.len() > 10 && &sub[0..4] == b"TIT2" {
                            decode(&sub[10..])
                        } else { format!("Chapter {}", meta.chapters.len() + 1) };
                        let label = format!("{} {title}", format_duration(start_ms as f64 / 1000.0));
                        meta.chapters.push((label, title));
                    }
                }
            }
            _ => {}
        }
        at += 10 + frame_size;
    }
    meta
}

fn audio_mp4(bytes: &[u8]) -> Result<AudioMeta, String> {
    let mut meta = AudioMeta::new();
    if bytes.len() < 12 || &bytes[4..8] != b"ftyp" {
        return Err("That file is not really M4A/M4B audio, so it was not read.".into());
    }
    let brand = &bytes[8..12];
    if brand == b"M4P " {
        return Err("This audiobook is DRM-protected, so it cannot be read here. Use a DRM-free copy.".into());
    }
    if !matches!(brand, b"M4A " | b"M4B " | b"mp42" | b"mp41" | b"isom" | b"iso2" | b"dash") {
        return Err("That MP4 brand is not supported audio here.".into());
    }
    fn walk(bytes: &[u8], start: usize, end: usize, depth: usize, meta: &mut AudioMeta)
        -> Result<(), String> {
        let u32be = |o: usize| u32::from_be_bytes([bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]]) as usize;
        let mut at = start;
        while at + 8 <= end && at + 8 <= bytes.len() {
            let mut size = u32be(at);
            let kind = &bytes[at + 4..at + 8];
            let mut header = 8;
            if size == 1 {
                if at + 16 > bytes.len() { break; }
                size = u64::from_be_bytes(bytes[at + 8..at + 16].try_into().unwrap()) as usize;
                header = 16;
            } else if size == 0 {
                size = end - at;
            }
            if size < header || at + size > bytes.len() + header { break; }
            let body = at + header;
            let body_end = (at + size).min(bytes.len());
            match kind {
                b"sinf" | b"schi" | b"drms" | b"enca" | b"encv" => {
                    return Err("This audiobook is DRM-protected, so it cannot be read here. Use a DRM-free copy.".into());
                }
                b"stsd" => {
                    // FairPlay nests sinf inside the sample entry
                    // (stbl > stsd > mp4a/drms > sinf), after the
                    // entry's fixed fields — a plain container walk
                    // never reaches it. Walk the sample entries and
                    // bounded-scan each entry body for a sinf/schi
                    // child atom header with a plausible size.
                    let mut ep = body + 8; // version/flags + entry count
                    while ep + 8 <= body_end {
                        let mut esize = u32be(ep);
                        let etype = &bytes[ep + 4..ep + 8];
                        let mut eheader = 8usize;
                        if esize == 1 {
                            if ep + 16 > body_end { break; }
                            esize = u64::from_be_bytes(
                                bytes[ep + 8..ep + 16].try_into().unwrap()) as usize;
                            eheader = 16;
                        } else if esize == 0 {
                            esize = body_end - ep;
                        }
                        if esize < eheader || ep + esize > body_end + 8 { break; }
                        let e_end = (ep + esize).min(body_end);
                        if matches!(etype, b"drms" | b"enca" | b"encv") {
                            return Err("This audiobook is DRM-protected, so it cannot be read here. Use a DRM-free copy.".into());
                        }
                        let scan_to = e_end.min(ep + eheader + 262144);
                        let mut sp = ep + eheader;
                        while sp + 8 <= scan_to {
                            if matches!(&bytes[sp + 4..sp + 8], b"sinf" | b"schi") {
                                let ssize = u32be(sp);
                                if ssize >= 8 && sp + ssize <= e_end + 8 {
                                    return Err("This audiobook is DRM-protected, so it cannot be read here. Use a DRM-free copy.".into());
                                }
                            }
                            sp += 1;
                        }
                        ep += esize;
                    }
                }
                b"mvhd" if body + 20 <= body_end => {
                    let version = bytes[body];
                    let (timescale, duration) = if version == 1 {
                        (u32be(body + 20) as u64,
                         u64::from_be_bytes(bytes[body + 24..body + 32].try_into().unwrap_or([0; 8])))
                    } else {
                        (u32be(body + 12) as u64, u32be(body + 16) as u64)
                    };
                    if timescale > 0 && duration > 0 {
                        meta.duration = Some(duration as f64 / timescale as f64);
                    }
                }
                b"chpl" if body + 9 <= body_end => {
                    let mut p = body + 5;
                    let count = u32be(p);
                    p += 4;
                    for i in 0..count.min(1000) {
                        if p + 9 > body_end { break; }
                        let start = u64::from_be_bytes(bytes[p..p + 8].try_into().unwrap());
                        p += 8;
                        let len = bytes[p] as usize;
                        p += 1;
                        let title = String::from_utf8_lossy(
                            &bytes[p..(p + len).min(body_end)]).into_owned();
                        p += len;
                        let title = if title.is_empty() { format!("Chapter {}", i + 1) } else { title };
                        let label = format!("{} {title}",
                            format_duration(start as f64 / 10_000_000.0));
                        meta.chapters.push((label, title));
                    }
                }
                _ if kind == b"\xa9nam" || kind == b"\xa9ART" || kind == b"aART" || kind == b"\xa9alb" => {
                    let mut p = body;
                    while p + 8 <= body_end {
                        let inner = u32be(p);
                        if inner < 8 || p + inner > body_end + 8 { break; }
                        if &bytes[p + 4..p + 8] == b"data" && p + 16 <= body_end {
                            let value = String::from_utf8_lossy(
                                &bytes[p + 16..(p + inner).min(body_end)])
                                .replace('\0', "").trim().to_string();
                            match kind {
                                b"\xa9nam" => meta.title = Some(value),
                                b"\xa9alb" => meta.album = Some(value),
                                _ => meta.authors = vec![value],
                            }
                        }
                        p += inner;
                    }
                }
                b"moov" | b"trak" | b"mdia" | b"minf" | b"stbl" | b"udta" | b"ilst"
                    if depth < 6 => walk(bytes, body, body_end, depth + 1, meta)?,
                b"meta" if depth < 6 => walk(bytes, body + 4, body_end, depth + 1, meta)?,
                _ => {}
            }
            at += size;
        }
        Ok(())
    }
    walk(bytes, 0, bytes.len(), 0, &mut meta)?;
    Ok(meta)
}

fn audio_ogg(bytes: &[u8]) -> Result<AudioMeta, String> {
    let mut meta = AudioMeta::new();
    if bytes.len() < 4 || &bytes[0..4] != b"OggS" {
        return Err("That file is not really OGG/OPUS audio, so it was not read.".into());
    }
    let (mut sample_rate, mut last_granule) = (0u32, 0i64);
    let mut at = 0;
    let mut packets = 0;
    while at + 27 <= bytes.len() && packets < 4 && &bytes[at..at + 4] == b"OggS" {
        let granule = i64::from_le_bytes(bytes[at + 6..at + 14].try_into().unwrap());
        if granule > 0 { last_granule = granule; }
        let segments = bytes[at + 26] as usize;
        let size: usize = bytes[at + 27..at + 27 + segments].iter().map(|b| *b as usize).sum();
        let packet_start = at + 27 + segments;
        let packet = &bytes[packet_start..(packet_start + size).min(bytes.len())];
        if packet.starts_with(b"\x01vorbis") && packet.len() >= 16 {
            sample_rate = u32::from_le_bytes(packet[12..16].try_into().unwrap());
        } else if packet.starts_with(b"OpusHead") {
            sample_rate = 48000;
        } else if packet.starts_with(b"\x03vorbis") || packet.starts_with(b"OpusTags") {
            let comments = String::from_utf8_lossy(packet).into_owned();
            for key in ["TITLE=", "ARTIST=", "ALBUM="] {
                if let Some(found) = comments.to_ascii_uppercase().find(key) {
                    let value = comments[found + key.len()..]
                        .split(['\0', '\n']).next().unwrap_or("").trim().to_string();
                    match key {
                        "TITLE=" => meta.title = Some(value),
                        "ARTIST=" => meta.authors = vec![value],
                        _ => meta.album = Some(value),
                    }
                }
            }
        }
        packets += 1;
        at = packet_start + size;
    }
    let tail = bytes.len().saturating_sub(65536);
    let mut i = bytes.len().saturating_sub(27);
    while i >= tail {
        if &bytes[i..i + 4] == b"OggS" {
            let granule = i64::from_le_bytes(bytes[i + 6..i + 14].try_into().unwrap());
            if granule > last_granule { last_granule = granule; }
            break;
        }
        if i == 0 { break; }
        i -= 1;
    }
    if sample_rate > 0 && last_granule > 0 {
        meta.duration = Some(last_granule as f64 / sample_rate as f64);
    }
    Ok(meta)
}

fn audio_wav(bytes: &[u8]) -> Result<AudioMeta, String> {
    let mut meta = AudioMeta::new();
    if bytes.len() < 44 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
        return Err("That file is not really WAV audio, so it was not read.".into());
    }
    let u32le = |o: usize| u32::from_le_bytes([bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]]) as usize;
    let (mut byte_rate, mut data_bytes) = (0usize, 0usize);
    let mut at = 12;
    while at + 8 <= bytes.len() {
        let id = &bytes[at..at + 4];
        let size = u32le(at + 4);
        let body = at + 8;
        if id == b"fmt " && size >= 16 && body + 12 <= bytes.len() {
            byte_rate = u32le(body + 8);
        } else if id == b"data" {
            data_bytes = size.min(bytes.len().saturating_sub(body));
        } else if id == b"LIST" && body + 4 <= bytes.len() && &bytes[body..body + 4] == b"INFO" {
            let mut p = body + 4;
            while p + 8 <= body + size && p + 8 <= bytes.len() {
                let sub = &bytes[p..p + 4];
                let sub_size = u32le(p + 4);
                let value = cp1252(&bytes[p + 8..(p + 8 + sub_size).min(bytes.len())])
                    .replace('\0', "").trim().to_string();
                match sub {
                    b"INAM" => meta.title = Some(value),
                    b"IART" => meta.authors = vec![value],
                    b"IPRD" => meta.album = Some(value),
                    _ => {}
                }
                p += 8 + sub_size + (sub_size % 2);
            }
        }
        if size > bytes.len() { break; }
        at = body + size + (size % 2);
    }
    if byte_rate > 0 && data_bytes > 0 {
        meta.duration = Some(data_bytes as f64 / byte_rate as f64);
    }
    Ok(meta)
}

fn audio_flac(bytes: &[u8]) -> Result<AudioMeta, String> {
    let mut meta = AudioMeta::new();
    if bytes.len() < 4 || &bytes[0..4] != b"fLaC" {
        return Err("That file is not really FLAC audio, so it was not read.".into());
    }
    let mut at = 4;
    while at + 4 <= bytes.len() {
        let last = bytes[at] & 0x80 != 0;
        let kind = bytes[at] & 0x7f;
        let size = ((bytes[at + 1] as usize) << 16) | ((bytes[at + 2] as usize) << 8)
            | bytes[at + 3] as usize;
        let body = at + 4;
        if body + size > bytes.len() { break; }
        if kind == 0 && size >= 18 {
            let sample_rate = ((bytes[body + 10] as u32) << 12)
                | ((bytes[body + 11] as u32) << 4) | (bytes[body + 12] as u32 >> 4);
            let packed = u64::from_be_bytes(bytes[body + 10..body + 18].try_into().unwrap());
            let total = packed & 0xf_ffff_ffff;
            if sample_rate > 0 && total > 0 {
                meta.duration = Some(total as f64 / sample_rate as f64);
            }
        } else if kind == 4 {
            let comments = String::from_utf8_lossy(&bytes[body..body + size]).into_owned();
            for key in ["TITLE=", "ARTIST=", "ALBUM="] {
                if let Some(found) = comments.to_ascii_uppercase().find(key) {
                    let value = comments[found + key.len()..]
                        .split(['\0', '\n']).next().unwrap_or("").trim().to_string();
                    match key {
                        "TITLE=" => meta.title = Some(value),
                        "ARTIST=" => meta.authors = vec![value],
                        _ => meta.album = Some(value),
                    }
                }
            }
        }
        at = body + size;
        if last { break; }
    }
    Ok(meta)
}

pub fn parse_audio(ext: &str, bytes: &[u8]) -> Result<Parsed, String> {
    let meta = match ext {
        "mp3" => {
            let meta = audio_id3(bytes);
            if meta.title.is_none() && meta.duration.is_none()
                && !(bytes.len() > 1 && bytes[0] == 0xff && bytes[1] & 0xe0 == 0xe0) {
                return Err("That file is not really MP3 audio, so it was not read.".into());
            }
            meta
        }
        "m4a" | "m4b" => audio_mp4(bytes)?,
        "ogg" | "opus" => audio_ogg(bytes)?,
        "wav" => audio_wav(bytes)?,
        _ => audio_flac(bytes)?,
    };
    meta.finish(ext)
}

pub fn parse_image_meta(ext: &str, bytes: &[u8]) -> Result<Parsed, String> {
    let (mut width, mut height) = (0usize, 0usize);
    let (mut title, mut authors) = (None, Vec::new());
    let u32be = |o: usize| u32::from_be_bytes([bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]]) as usize;
    let u32le = |o: usize| u32::from_le_bytes([bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]]) as usize;
    match ext {
        "png" => {
            if bytes.len() < 8 || &bytes[1..4] != b"PNG" {
                return Err("That file is not really PNG, so it was not read.".into());
            }
            let mut at = 8;
            while at + 12 <= bytes.len() {
                let size = u32be(at);
                let kind = &bytes[at + 4..at + 8];
                let body = at + 8;
                if body + size > bytes.len() { break; }
                if kind == b"IHDR" && size >= 8 {
                    width = u32be(body);
                    height = u32be(body + 4);
                } else if kind == b"tEXt" {
                    let chunk = &bytes[body..body + size];
                    if let Some(nul) = chunk.iter().position(|b| *b == 0) {
                        let key = cp1252(&chunk[..nul]);
                        let value = cp1252(&chunk[nul + 1..]).trim().to_string();
                        if key.eq_ignore_ascii_case("title") { title = Some(value); }
                        else if key.eq_ignore_ascii_case("author") { authors.push(value); }
                    }
                }
                at = body + size + 4;
                if kind == b"IEND" { break; }
            }
        }
        "jpg" | "jpeg" => {
            if bytes.len() < 2 || bytes[0] != 0xff || bytes[1] != 0xd8 {
                return Err("That file is not really JPEG, so it was not read.".into());
            }
            let mut at = 2;
            while at + 4 <= bytes.len() {
                if bytes[at] != 0xff { break; }
                let marker = bytes[at + 1];
                if marker == 0xd9 || marker == 0xda { break; }
                let size = u16::from_be_bytes([bytes[at + 2], bytes[at + 3]]) as usize;
                if size < 2 || at + 2 + size > bytes.len() + 2 { break; }
                let body = at + 4;
                if matches!(marker, 0xc0..=0xc2) && size >= 7 {
                    height = u16::from_be_bytes([bytes[body + 1], bytes[body + 2]]) as usize;
                    width = u16::from_be_bytes([bytes[body + 3], bytes[body + 4]]) as usize;
                } else if marker == 0xfe {
                    title = Some(cp1252(&bytes[body..(at + 2 + size).min(bytes.len())])
                        .replace('\0', "").trim().to_string());
                }
                at += 2 + size;
            }
        }
        _ => {
            if bytes.len() < 12 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WEBP" {
                return Err("That file is not really WebP, so it was not read.".into());
            }
            let mut at = 12;
            while at + 8 <= bytes.len() {
                let kind = &bytes[at..at + 4];
                let size = u32le(at + 4);
                let body = at + 8;
                if body + size > bytes.len() { break; }
                match kind {
                    b"VP8X" if size >= 10 => {
                        width = 1 + (bytes[body + 4] as usize
                            | (bytes[body + 5] as usize) << 8 | (bytes[body + 6] as usize) << 16);
                        height = 1 + (bytes[body + 7] as usize
                            | (bytes[body + 8] as usize) << 8 | (bytes[body + 9] as usize) << 16);
                    }
                    b"VP8 " if size >= 10 => {
                        width = (u16::from_le_bytes([bytes[body + 6], bytes[body + 7]]) & 0x3fff) as usize;
                        height = (u16::from_le_bytes([bytes[body + 8], bytes[body + 9]]) & 0x3fff) as usize;
                    }
                    b"VP8L" if size >= 5 => {
                        let bits = u32le(body + 1);
                        width = 1 + (bits & 0x3fff);
                        height = 1 + ((bits >> 14) & 0x3fff);
                    }
                    b"XMP " => {
                        let xmp = String::from_utf8_lossy(
                            &bytes[body..body + size.min(65536)]).into_owned();
                        title = tag_text(&xmp, "title").or(title);
                        if let Some(creator) = tag_text(&xmp, "creator") { authors.push(creator); }
                    }
                    _ => {}
                }
                at = body + size + (size % 2);
            }
        }
    }
    if width == 0 || height == 0 {
        return Err("That image is damaged, so it was not read.".into());
    }
    let text = format!("Image dimensions: {width}×{height}. Preview and metadata only; no OCR text is included in this receipt.");
    finish(title, authors, vec![("Image".into(), text)])
}


#[cfg(test)]
mod tests {
    use super::*;

    fn mobi(encryption: u16, compression: u16) -> Vec<u8> {
        let html = b"<html><body><h1>Chapter One</h1><p>Hello cafe world.</p></body></html>";
        let title = b"Rust MOBI";
        let author = b"Rust Author";
        let mut exth = Vec::new();
        exth.extend_from_slice(b"EXTH");
        exth.extend_from_slice(&((12 + 8 + author.len()) as u32).to_be_bytes());
        exth.extend_from_slice(&1u32.to_be_bytes());
        exth.extend_from_slice(&100u32.to_be_bytes());
        exth.extend_from_slice(&((8 + author.len()) as u32).to_be_bytes());
        exth.extend_from_slice(author);
        let header_len = 232usize;
        let mut r0 = vec![0u8; 16 + header_len + exth.len() + title.len()];
        r0[0..2].copy_from_slice(&compression.to_be_bytes());
        r0[4..8].copy_from_slice(&(html.len() as u32).to_be_bytes());
        r0[8..10].copy_from_slice(&1u16.to_be_bytes());
        r0[12..14].copy_from_slice(&encryption.to_be_bytes());
        r0[16..20].copy_from_slice(b"MOBI");
        r0[20..24].copy_from_slice(&(header_len as u32).to_be_bytes());
        r0[28..32].copy_from_slice(&65001u32.to_be_bytes());
        r0[84..88].copy_from_slice(&((16 + header_len + exth.len()) as u32).to_be_bytes());
        r0[88..92].copy_from_slice(&(title.len() as u32).to_be_bytes());
        r0[128..132].copy_from_slice(&0x40u32.to_be_bytes());
        r0[16 + header_len..16 + header_len + exth.len()].copy_from_slice(&exth);
        r0[16 + header_len + exth.len()..].copy_from_slice(title);
        let mut out = vec![0u8; 78 + 16];
        out[60..68].copy_from_slice(b"BOOKMOBI");
        out[76..78].copy_from_slice(&2u16.to_be_bytes());
        out[78..82].copy_from_slice(&((78 + 16) as u32).to_be_bytes());
        out[86..90].copy_from_slice(&((78 + 16 + r0.len()) as u32).to_be_bytes());
        out.extend_from_slice(&r0);
        out.extend_from_slice(html);
        out
    }

    #[test]
    fn mobi_plain_and_drm() {
        let parsed = parse_mobi(&mobi(0, 1)).unwrap();
        assert_eq!(parsed.title.as_deref(), Some("Rust MOBI"));
        assert_eq!(parsed.authors, ["Rust Author"]);
        assert!(parsed.text.contains("Hello cafe world."));
        assert!(parse_mobi(&mobi(2, 1)).unwrap_err().contains("DRM"));
        assert!(parse_mobi(&mobi(0, 17480)).unwrap_err().contains("HUFF"));
    }

    #[test]
    fn palmdoc_back_reference() {
        // "abc" literal, then copy distance 3 length 6, then space+'w'.
        let data = [3, b'a', b'b', b'c', 0x80 | ((3 << 3 | 3) >> 8) as u8, ((3 << 3 | 3) & 0xff) as u8, b'w' ^ 0x80];
        assert_eq!(palmdoc(&data).unwrap(), b"abcabcabc w");
    }

    #[test]
    fn rtf_fb2_txt() {
        let rtf = parse_rtf(br"{\rtf1{\info{\title T}{\author A}}Caf\'e9\par Next}").unwrap();
        assert_eq!(rtf.title.as_deref(), Some("T"));
        assert!(rtf.text.contains("Café"));
        let fb2 = parse_fb2("<FictionBook><description><title-info><book-title>B</book-title></title-info></description><body><section><title><p>One</p></title><p>Text.</p></section></body></FictionBook>".as_bytes()).unwrap();
        assert_eq!(fb2.chapters, ["One"]);
        assert!(parse_fb2(b"<!DOCTYPE FictionBook [<!ENTITY x SYSTEM \"file:///etc/passwd\">]><FictionBook/>")
            .unwrap_err().contains("external"));
        let legacy = parse_txt(&[b'C', b'a', b'f', 0xe9]).unwrap();
        assert!(legacy.text.contains("Café"));
    }

    #[test]
    fn mobi_non_monotonic_offsets_do_not_panic() {
        let mut bytes = mobi(0, 1);
        // Second record offset points backwards into the header.
        bytes[86..90].copy_from_slice(&10u32.to_be_bytes());
        assert!(parse_mobi(&bytes).unwrap_err().contains("damaged"));
        let mut kfx = b"CONT".to_vec();
        kfx.resize(100, 0);
        assert!(parse_mobi(&kfx).unwrap_err().contains("KFX"));
    }

    #[test]
    fn legacy_encodings_cp1251_ansicpg_utf32() {
        // Привет in windows-1251.
        let privet: [u8; 6] = [0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2];
        let mut fb2 = b"<?xml version=\"1.0\" encoding=\"windows-1251\"?><FictionBook><description><title-info><book-title>".to_vec();
        fb2.extend_from_slice(&privet);
        fb2.extend_from_slice(b"</book-title></title-info></description><body><section><p>");
        fb2.extend_from_slice(&privet);
        fb2.extend_from_slice(b"</p></section></body></FictionBook>");
        assert!(parse_fb2(&fb2).unwrap().text.contains("Привет"));
        let rtf = parse_rtf(br"{\rtf1\ansi\ansicpg1251 Caf\'cf\'f0\'e8\'e2\'e5\'f2\par}").unwrap();
        assert!(rtf.text.contains("Привет"), "{}", rtf.text);
        let mut utf32 = vec![0xff, 0xfe, 0, 0];
        for c in "Café title\nBody".chars() {
            utf32.extend_from_slice(&(c as u32).to_le_bytes());
        }
        assert!(parse_txt(&utf32).unwrap().text.contains("Café"));
        // RTF surrogate pair: U+1F600 as \u-10179?\u-8704?
        let emoji = parse_rtf(br"{\rtf1\ansi \u-10179?\u-8704?\par}").unwrap();
        assert!(emoji.text.contains('\u{1f600}'), "{}", emoji.text);
    }

    #[test]
    fn html_markdown_djvu_audio_image() {
        let html = parse_html(b"<html><head><title>T</title><meta name=\"author\" content=\"A\"></head><body><nav>Menu</nav><h1>One</h1><p>Hello.</p><script>x()</script></body></html>").unwrap();
        assert_eq!(html.title.as_deref(), Some("T"));
        assert!(html.text.contains("Hello.") && !html.text.contains("Menu"));
        let md = parse_markdown(b"---\ntitle: MD Title\nauthor: Md Author\n---\n# One\nHello.").unwrap();
        assert_eq!(md.title.as_deref(), Some("MD Title"));
        // Minimal DjVu: AT&TFORM + DJVU + INFO + TXTa.
        let mut djvu = Vec::new();
        let info = [0x04, 0xb0, 0x06, 0x40, 0, 0, 0, 0, 0, 0];
        let text = b"\0\0\x15Hello djvu text layer";
        let mut form = b"DJVU".to_vec();
        form.extend_from_slice(b"INFO");
        form.extend_from_slice(&(info.len() as u32).to_be_bytes());
        form.extend_from_slice(&info);
        form.extend_from_slice(b"TXTa");
        form.extend_from_slice(&(text.len() as u32).to_be_bytes());
        form.extend_from_slice(text);
        djvu.extend_from_slice(b"AT&TFORM");
        djvu.extend_from_slice(&(form.len() as u32).to_be_bytes());
        djvu.extend_from_slice(&form);
        assert!(parse_djvu(&djvu).unwrap().text.contains("Hello djvu"));
        // WAV: fmt + LIST INFO + data.
        let mut wav = Vec::new();
        let chunk = |id: &[u8; 4], data: &[u8]| {
            let mut out = id.to_vec();
            out.extend_from_slice(&(data.len() as u32).to_le_bytes());
            out.extend_from_slice(data);
            if data.len() % 2 == 1 { out.push(0); }
            out
        };
        let mut fmt = vec![1, 0, 1, 0];
        fmt.extend_from_slice(&8000u32.to_le_bytes());
        fmt.extend_from_slice(&16000u32.to_le_bytes());
        fmt.extend_from_slice(&[2, 0, 16, 0]);
        let mut info = b"INFO".to_vec();
        info.extend_from_slice(&chunk(b"INAM", b"Rust WAV\0"));
        let mut body = b"WAVE".to_vec();
        body.extend_from_slice(&chunk(b"fmt ", &fmt));
        body.extend_from_slice(&chunk(b"LIST", &info));
        body.extend_from_slice(&chunk(b"data", &vec![0u8; 16000 * 30]));
        wav.extend_from_slice(b"RIFF");
        wav.extend_from_slice(&(body.len() as u32).to_le_bytes());
        wav.extend_from_slice(&body);
        let parsed = parse_audio("wav", &wav).unwrap();
        assert_eq!(parsed.title.as_deref(), Some("Rust WAV"));
        assert!(parsed.text.contains("0m 30s"), "{}", parsed.text);
        // PNG IHDR + tEXt.
        let mut png = vec![0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a];
        let png_chunk = |kind: &[u8; 4], data: &[u8]| {
            let mut out = (data.len() as u32).to_be_bytes().to_vec();
            out.extend_from_slice(kind);
            out.extend_from_slice(data);
            out.extend_from_slice(&[0, 0, 0, 0]);
            out
        };
        let mut ihdr = 640u32.to_be_bytes().to_vec();
        ihdr.extend_from_slice(&480u32.to_be_bytes());
        ihdr.extend_from_slice(&[8, 2, 0, 0, 0]);
        png.extend_from_slice(&png_chunk(b"IHDR", &ihdr));
        png.extend_from_slice(&png_chunk(b"tEXt", b"Title\0Rust PNG"));
        png.extend_from_slice(&png_chunk(b"IEND", &[]));
        let image = parse_image_meta("png", &png).unwrap();
        assert_eq!(image.title.as_deref(), Some("Rust PNG"));
        assert!(image.text.contains("640×480"));
    }

    // ── KF8 fixtures: INDX skeleton/fragment + FDST, spec layout ──────
    fn vwi(mut n: usize) -> Vec<u8> {
        let mut bytes = vec![(n & 0x7f) as u8];
        n /= 128;
        while n > 0 { bytes.insert(0, (n & 0x7f) as u8); n /= 128; }
        *bytes.last_mut().unwrap() |= 0x80;
        bytes
    }
    type IndxEntry<'a> = (&'a str, &'a [(usize, &'a [usize])]);
    fn indx_index(tag_defs: &[(u8, u8, u8)],
        entries: &[IndxEntry<'_>]) -> Vec<Vec<u8>> {
        let mut tagx = vec![0u8; 12 + (tag_defs.len() + 1) * 4];
        tagx[0..4].copy_from_slice(b"TAGX");
        let tagx_len = tagx.len() as u32;
        tagx[4..8].copy_from_slice(&tagx_len.to_be_bytes());
        tagx[8..12].copy_from_slice(&1u32.to_be_bytes());
        for (i, t) in tag_defs.iter().enumerate() {
            tagx[12 + i * 4] = t.0;
            tagx[13 + i * 4] = t.1;
            tagx[14 + i * 4] = t.2;
        }
        tagx[12 + tag_defs.len() * 4 + 3] = 1;
        let mut meta = vec![0u8; 192 + tagx.len()];
        meta[0..4].copy_from_slice(b"INDX");
        meta[4..8].copy_from_slice(&192u32.to_be_bytes());
        meta[20..24].copy_from_slice(&((192 + tagx.len()) as u32).to_be_bytes());
        meta[24..28].copy_from_slice(&1u32.to_be_bytes());
        meta[28..32].copy_from_slice(&65001u32.to_be_bytes());
        meta[36..40].copy_from_slice(&(entries.len() as u32).to_be_bytes());
        meta[180..184].copy_from_slice(&192u32.to_be_bytes());
        meta[192..].copy_from_slice(&tagx);
        let mut entry_bufs: Vec<Vec<u8>> = Vec::new();
        for (key, values) in entries {
            let mut control = 0u8;
            let mut value_bufs: Vec<u8> = Vec::new();
            for (tag, _, mask) in tag_defs {
                if let Some((_, vals)) = values.iter().find(|(t, _)| *t == *tag as usize) {
                    let mut shift = 0;
                    let mut m = *mask;
                    while m != 0 && m & 1 == 0 { m >>= 1; shift += 1; }
                    control |= (1u8 << shift) & mask;
                    for v in *vals { value_bufs.extend_from_slice(&vwi(*v)); }
                }
            }
            let mut buf = vec![key.len() as u8];
            buf.extend_from_slice(key.as_bytes());
            buf.push(control);
            buf.extend_from_slice(&value_bufs);
            entry_bufs.push(buf);
        }
        let entries_len: usize = entry_bufs.iter().map(|b| b.len()).sum();
        let mut rec = vec![0u8; 192 + entries_len + 4 + entries.len() * 2];
        rec[0..4].copy_from_slice(b"INDX");
        rec[4..8].copy_from_slice(&192u32.to_be_bytes());
        rec[20..24].copy_from_slice(&((192 + entries_len) as u32).to_be_bytes());
        rec[24..28].copy_from_slice(&(entries.len() as u32).to_be_bytes());
        rec[28..32].copy_from_slice(&65001u32.to_be_bytes());
        let mut off = 192usize;
        for (i, b) in entry_bufs.iter().enumerate() {
            rec[off..off + b.len()].copy_from_slice(b);
            rec[192 + entries_len + 4 + i * 2..192 + entries_len + 6 + i * 2]
                .copy_from_slice(&(off as u16).to_be_bytes());
            off += b.len();
        }
        rec[192 + entries_len..192 + entries_len + 4].copy_from_slice(b"IDXT");
        vec![meta, rec]
    }
    fn kf8_records(encryption: u16) -> Vec<Vec<u8>> {
        let skel1 = "<html><head><title>One</title></head><body></body></html>";
        let frag1 = "<h1>Chapter One</h1><p>Lucia watched the sea from the lighthouse.</p>";
        let skel2 = "<html><head><title>Two</title></head><body></body></html>";
        let frag2 = "<h1>Chapter Two</h1><p>Tomas reached the harbour early.</p>";
        let flow0 = format!("{skel1}{frag1}{skel2}{frag2}");
        let all_text = format!("{flow0}p {{ color: red; }}");
        let insert1 = skel1.find("</body>").unwrap();
        let insert2 = flow0[skel1.len() + frag1.len()..].find("</body>").unwrap()
            + skel1.len() + frag1.len();
        let frag_index = indx_index(&[(2, 1, 1), (3, 1, 2), (4, 1, 4), (6, 2, 8)], &[
            (&insert1.to_string(), &[(2, &[0][..]), (3, &[0][..]), (4, &[0][..]),
                (6, &[0, frag1.len()][..])]),
            (&insert2.to_string(), &[(2, &[0][..]), (3, &[1][..]), (4, &[1][..]),
                (6, &[0, frag2.len()][..])]),
        ]);
        let skel_index = indx_index(&[(1, 1, 1), (6, 2, 2)], &[
            ("SKEL0000000000", &[(1, &[1][..]), (6, &[0, skel1.len()][..])]),
            ("SKEL0000000001", &[(1, &[1][..]),
                (6, &[skel1.len() + frag1.len(), skel2.len()][..])]),
        ]);
        let mut fdst = vec![0u8; 28];
        fdst[0..4].copy_from_slice(b"FDST");
        fdst[4..8].copy_from_slice(&12u32.to_be_bytes());
        fdst[8..12].copy_from_slice(&2u32.to_be_bytes());
        fdst[16..20].copy_from_slice(&(flow0.len() as u32).to_be_bytes());
        fdst[20..24].copy_from_slice(&(flow0.len() as u32).to_be_bytes());
        fdst[24..28].copy_from_slice(&(all_text.len() as u32).to_be_bytes());
        let header_len = 264usize;
        let title = b"The KF8 Lighthouse";
        let exth_rec = |kind: u32, val: &[u8]| {
            let mut b = Vec::new();
            b.extend_from_slice(&kind.to_be_bytes());
            b.extend_from_slice(&((8 + val.len()) as u32).to_be_bytes());
            b.extend_from_slice(val);
            b
        };
        let exth_body = [exth_rec(100, b"Ana Example"), exth_rec(503, title)].concat();
        let mut exth = Vec::new();
        exth.extend_from_slice(b"EXTH");
        exth.extend_from_slice(&((12 + exth_body.len()) as u32).to_be_bytes());
        exth.extend_from_slice(&2u32.to_be_bytes());
        exth.extend_from_slice(&exth_body);
        let mut rec0 = vec![0u8; 16 + header_len + exth.len() + title.len()];
        rec0[0..2].copy_from_slice(&1u16.to_be_bytes()); // uncompressed
        rec0[4..8].copy_from_slice(&(all_text.len() as u32).to_be_bytes());
        rec0[8..10].copy_from_slice(&1u16.to_be_bytes());
        rec0[12..14].copy_from_slice(&encryption.to_be_bytes());
        rec0[16..20].copy_from_slice(b"MOBI");
        rec0[20..24].copy_from_slice(&(header_len as u32).to_be_bytes());
        rec0[28..32].copy_from_slice(&65001u32.to_be_bytes());
        rec0[36..40].copy_from_slice(&8u32.to_be_bytes()); // KF8 version
        rec0[84..88].copy_from_slice(&((16 + header_len + exth.len()) as u32).to_be_bytes());
        rec0[88..92].copy_from_slice(&(title.len() as u32).to_be_bytes());
        rec0[128..132].copy_from_slice(&0x40u32.to_be_bytes());
        rec0[192..196].copy_from_slice(&6u32.to_be_bytes()); // FDST record
        rec0[196..200].copy_from_slice(&2u32.to_be_bytes()); // flow count
        rec0[248..252].copy_from_slice(&2u32.to_be_bytes()); // fragment index
        rec0[252..256].copy_from_slice(&4u32.to_be_bytes()); // skeleton index
        rec0[16 + header_len..16 + header_len + exth.len()].copy_from_slice(&exth);
        rec0[16 + header_len + exth.len()..].copy_from_slice(title);
        let mut records = vec![rec0, all_text.into_bytes()];
        records.extend(frag_index);
        records.extend(skel_index);
        records.push(fdst);
        records
    }
    fn pdb_wrap(records: &[Vec<u8>]) -> Vec<u8> {
        let mut out = vec![0u8; 78 + records.len() * 8];
        out[60..68].copy_from_slice(b"BOOKMOBI");
        out[76..78].copy_from_slice(&(records.len() as u16).to_be_bytes());
        let mut off = out.len();
        for (i, r) in records.iter().enumerate() {
            out[78 + i * 8..82 + i * 8].copy_from_slice(&(off as u32).to_be_bytes());
            off += r.len();
        }
        for r in records { out.extend_from_slice(r); }
        out
    }

    #[test]
    fn kf8_reconstruction_dual_and_missing_index() {
        let parsed = parse_mobi(&pdb_wrap(&kf8_records(0))).unwrap();
        assert_eq!(parsed.title.as_deref(), Some("The KF8 Lighthouse"));
        assert_eq!(parsed.authors, ["Ana Example"]);
        assert_eq!(parsed.chapters, ["Chapter One", "Chapter Two"]);
        assert!(parsed.text.contains("Lucia watched the sea"));
        assert!(parsed.text.contains("Tomas reached the harbour"));
        assert!(!parsed.text.contains("color: red"));
        assert!(parse_mobi(&pdb_wrap(&kf8_records(2))).unwrap_err().contains("DRM"));
        // Version 8 without the KF8 index: honest refusal, never half-read.
        let mut version8 = mobi(0, 1);
        let rec0_at = u32::from_be_bytes(
            [version8[78], version8[79], version8[80], version8[81]]) as usize;
        version8[rec0_at + 36..rec0_at + 40].copy_from_slice(&8u32.to_be_bytes());
        assert!(parse_mobi(&version8).unwrap_err().contains("skeleton/fragment"));
        // Dual MOBI6+KF8 prefers the KF8 half.
        let mobi6 = mobi(0, 1);
        let rec0_at = u32::from_be_bytes(
            [mobi6[78], mobi6[79], mobi6[80], mobi6[81]]) as usize;
        let text_at = u32::from_be_bytes(
            [mobi6[86], mobi6[87], mobi6[88], mobi6[89]]) as usize;
        let mut mobi6_r0 = mobi6[rec0_at..text_at].to_vec();
        // Append EXTH 121 naming record 2 as BOUNDARY: rebuild EXTH.
        let header_len = 232usize;
        let exth_at = 16 + header_len;
        let exth_len = u32::from_be_bytes([
            mobi6_r0[exth_at + 4], mobi6_r0[exth_at + 5],
            mobi6_r0[exth_at + 6], mobi6_r0[exth_at + 7]]) as usize;
        let mut boundary_rec = Vec::new();
        boundary_rec.extend_from_slice(&121u32.to_be_bytes());
        boundary_rec.extend_from_slice(&12u32.to_be_bytes());
        boundary_rec.extend_from_slice(&2u32.to_be_bytes());
        mobi6_r0.splice(exth_at + exth_len..exth_at + exth_len, boundary_rec);
        let new_exth_len = (exth_len + 12) as u32;
        mobi6_r0[exth_at + 4..exth_at + 8].copy_from_slice(&new_exth_len.to_be_bytes());
        let name_off = u32::from_be_bytes([
            mobi6_r0[84], mobi6_r0[85], mobi6_r0[86], mobi6_r0[87]]) + 12;
        mobi6_r0[84..88].copy_from_slice(&name_off.to_be_bytes());
        let mut records = vec![mobi6_r0, mobi6[text_at..].to_vec(),
            b"BOUNDARY".to_vec()];
        records.extend(kf8_records(0));
        let dual = parse_mobi(&pdb_wrap(&records)).unwrap();
        assert!(dual.text.contains("Lucia watched the sea"), "{}", dual.text);
        assert!(!dual.text.contains("Hello cafe world"));
    }

    #[test]
    fn fairplay_sinf_nested_in_stsd_mp4a_is_drm() {
        fn atom(kind: &[u8; 4], body: &[u8]) -> Vec<u8> {
            let mut out = ((8 + body.len()) as u32).to_be_bytes().to_vec();
            out.extend_from_slice(kind);
            out.extend_from_slice(body);
            out
        }
        let sinf = atom(b"sinf", &atom(b"schi", &[0; 4]));
        let mut mp4a_body = vec![0u8; 28];
        mp4a_body.extend_from_slice(&sinf);
        let mp4a = atom(b"mp4a", &mp4a_body);
        let mut stsd_body = vec![0u8; 8];
        stsd_body[4..8].copy_from_slice(&1u32.to_be_bytes());
        stsd_body.extend_from_slice(&mp4a);
        let trak = atom(b"trak", &atom(b"mdia", &atom(b"minf",
            &atom(b"stbl", &atom(b"stsd", &stsd_body)))));
        let mut file = atom(b"ftyp", b"M4B \0\0\0\0M4B mp42");
        file.extend_from_slice(&atom(b"moov", &trak));
        assert!(parse_audio("m4b", &file).unwrap_err().contains("DRM"));
        assert!(parse_audio("m4a", &file).unwrap_err().contains("DRM"));
    }
}
