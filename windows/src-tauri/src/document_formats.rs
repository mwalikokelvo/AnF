//! Bounded local parsers for MOBI, RTF, FB2 and legacy TXT, so chat and the
//! workspace read them exactly like PDF/EPUB. Pure std, no network, DRM and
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

pub fn decode_text(bytes: &[u8]) -> Result<String, String> {
    if bytes.starts_with(&[0xef, 0xbb, 0xbf]) {
        return Ok(String::from_utf8_lossy(&bytes[3..]).into_owned());
    }
    if bytes.starts_with(&[0xff, 0xfe]) || bytes.starts_with(&[0xfe, 0xff]) {
        let le = bytes[0] == 0xff;
        let units: Vec<u16> = bytes[2..].chunks_exact(2)
            .map(|c| if le { u16::from_le_bytes([c[0], c[1]]) } else { u16::from_be_bytes([c[0], c[1]]) })
            .collect();
        return Ok(String::from_utf16_lossy(&units));
    }
    let sample = &bytes[..bytes.len().min(4096)];
    let odd_nul = sample.iter().enumerate().filter(|(i, b)| i % 2 == 1 && **b == 0).count();
    let even_nul = sample.iter().enumerate().filter(|(i, b)| i % 2 == 0 && **b == 0).count();
    if odd_nul > sample.len() / 8 && even_nul == 0 || even_nul > sample.len() / 8 && odd_nul == 0 {
        let le = odd_nul > 0;
        let units: Vec<u16> = bytes.chunks_exact(2)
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
    let chars: Vec<char> = raw.chars().collect();
    let mut out = String::new();
    let mut stack: Vec<(bool, usize)> = Vec::new();
    let (mut skip, mut uc_skip, mut pending) = (false, 1usize, 0usize);
    let mut i = 0;
    while i < chars.len() {
        match chars[i] {
            '{' => { stack.push((skip, uc_skip)); i += 1; }
            '}' => { let (s, u) = stack.pop().unwrap_or((false, 1)); skip = s; uc_skip = u; i += 1; }
            '\\' => {
                let rest: String = chars[i + 1..].iter().take(24).collect();
                if rest.starts_with('\'') && rest.len() >= 3 {
                    if let Ok(byte) = u8::from_str_radix(&rest[1..3], 16) {
                        if !skip && pending == 0 { out.push_str(&cp1252(&[byte])); }
                        else if pending > 0 { pending -= 1; }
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
                            if let Some(c) = u32::try_from(n).ok().and_then(char::from_u32) { out.push(c); }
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
    let xml = decode_text(bytes)?;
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
        let script = rest_lower.find("<script").map(|at| (at, "</script>"));
        let style = rest_lower.find("<style").map(|at| (at, "</style>"));
        let next = [script, style].into_iter().flatten().min_by_key(|(at, _)| *at);
        match next {
            Some((at, close)) => {
                cleaned.push_str(&rest[..at]);
                cleaned.push(' ');
                match rest_lower[at..].find(close) {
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

pub fn parse_mobi(bytes: &[u8]) -> Result<Parsed, String> {
    let u16be = |o: usize| u16::from_be_bytes([bytes[o], bytes[o + 1]]) as usize;
    let u32be = |o: usize| u32::from_be_bytes([bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]]) as usize;
    if bytes.len() < 78 || &bytes[60..68] != b"BOOKMOBI" {
        return Err("That file is not really MOBI, so it was not read.".into());
    }
    let count = u16be(76);
    if count == 0 || count > 10000 || 78 + count * 8 > bytes.len() {
        return Err("This MOBI book is damaged, so it was not read.".into());
    }
    let offsets: Vec<usize> = (0..count).map(|i| u32be(78 + i * 8)).collect();
    if offsets.iter().any(|o| *o >= bytes.len()) {
        return Err("This MOBI book is damaged, so it was not read.".into());
    }
    let record = |i: usize| &bytes[offsets[i]..if i + 1 < count { offsets[i + 1] } else { bytes.len() }];
    let r0 = record(0);
    if r0.len() < 16 { return Err("This MOBI book is damaged, so it was not read.".into()); }
    let base = offsets[0];
    let compression = u16be(base);
    let text_length = u32be(base + 4);
    let text_records = u16be(base + 8);
    if u16be(base + 12) != 0 {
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
    if r0.len() >= 132 && &r0[16..20] == b"MOBI" {
        let header_len = u32be(base + 20);
        utf8 = u32be(base + 28) == 65001;
        let (name_off, name_len) = (u32be(base + 84), u32be(base + 88));
        if name_off + name_len <= r0.len() && name_len < 1000 {
            let raw = &r0[name_off..name_off + name_len];
            title = Some(if utf8 { String::from_utf8_lossy(raw).into_owned() } else { cp1252(raw) });
        }
        if header_len >= 228 && r0.len() >= 244 { extra_flags = u16be(base + 242); }
        let exth_at = 16 + header_len;
        if u32be(base + 128) & 0x40 != 0 && r0.len() > exth_at + 12 && &r0[exth_at..exth_at + 4] == b"EXTH" {
            let end = r0.len().min(exth_at + u32be(base + exth_at + 4));
            let mut at = exth_at + 12;
            while at + 8 <= end {
                let (kind, len) = (u32be(base + at), u32be(base + at + 4));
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
    for i in 1..=text_records.min(count.saturating_sub(1)) {
        let mut data = record(i).to_vec();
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

pub fn parse(ext: &str, bytes: &[u8]) -> Result<Parsed, String> {
    match ext {
        "mobi" | "azw" => parse_mobi(bytes),
        "rtf" => parse_rtf(bytes),
        "fb2" => parse_fb2(bytes),
        _ => parse_txt(bytes),
    }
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
}
