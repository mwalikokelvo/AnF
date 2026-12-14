//! Pure, std-only rules for the verified model download: the pinned manifest,
//! which hosts a download may touch, how a partial file is resumed or
//! discarded, and how a response is accepted. No I/O, so it can be unit-tested
//! (and compiled with plain `rustc --test`) anywhere.
use std::net::IpAddr;

/// One model the app may download. The webview only ever sends `id`; the URL,
/// size and hash below are the single source of truth and live in Rust.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ModelSpec {
    pub id: &'static str,
    /// File name under `local-ai/models/`. Never taken from the network.
    pub file: &'static str,
    pub url: &'static str,
    /// Lower-case hex SHA-256 of the complete file, from the Hub's LFS/Xet pointer.
    pub sha256: &'static str,
    /// Exact size in bytes. Also the hard cap for the transfer.
    pub size: u64,
}

// Pinned model: DeepSeek V4 Pro Qwen3.5 9B Uncensored (heretic), Q4_K_M quant.
// Exact size and SHA-256 read from Hugging Face LFS raw pointer:
// https://huggingface.co/mradermacher/DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic-GGUF
pub const MODELS: [ModelSpec; 2] = [
    ModelSpec {
        id: "deepseek-v4-pro-qwen3.5-9b",
        file: "DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf",
        url: "https://huggingface.co/mradermacher/DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic-GGUF/resolve/main/DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf",
        sha256: "b4363b5710a29a03cab49bc10df92ca688f891eba1a63cae912e4d96f3fd7a65",
        size: 5_780_092_768,
    },
    // Always-on brain for <=12 GB / integrated-graphics machines (first-run
    // readiness gate). Exact size and SHA-256 corroborated byte-for-byte from
    // the Hub file at the pinned revision below; the URL pins that revision so
    // the file can never drift under the hash.
    ModelSpec {
        id: "qwen3.5-4b",
        file: "Qwen3.5-4B-UD-Q4_K_XL.gguf",
        url: "https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/resolve/e87f176479d0855a907a41277aca2f8ee7a09523/Qwen3.5-4B-UD-Q4_K_XL.gguf",
        sha256: "b252c5610a42ca82d20fe2a12813e9d069eed89292907e26c783eeb0bc961bc7",
        size: 2_912_109_728,
    },
];

pub fn spec(id: &str) -> Option<&'static ModelSpec> {
    // Routine/fast profiles run the always-on 4B; the 9B is the escalation brain.
    if id == MODELS[1].id || matches!(id, "fast" | "balanced" | "qwen3-0.6b-fast" | "qwen3-1.7b-balanced") {
        return Some(&MODELS[1]);
    }
    if id == MODELS[0].id
        || matches!(
            id,
            "local"
                | "default"
                | "deepseek-v4.1-flash"
                | "deepseek-v3.2-reasoning"
                | "deepseek-v3.2"
                | "deepseek-r1-distill-qwen-1.5b"
                | "deepseek-r1-distill"
                | "kimi-k3-thinking"
                | "kimi-k3"
                | "kimi-linear-a3b"
                | "kimi-linear"
        )
    {
        Some(&MODELS[0])
    } else {
        None
    }
}

/// Runtime slot a model serves: 4B is the fast/always-on slot, 9B the default escalation slot.
pub fn slot_of(spec: &ModelSpec) -> &'static str {
    if spec.id == MODELS[1].id { "fast" } else { "default" }
}

pub const MAX_REDIRECTS: usize = 5;

/// Model formats AnF may download: data-only weights, never code. Pickle-family
/// files (.pkl/.pt/.pth/.bin/.ckpt/.joblib) can execute code when loaded, and
/// executables/archives are not models, so both are refused outright — a new
/// manifest entry cannot smuggle one in. `.onnx` is the ears' sherpa format
/// (protobuf graph, no pickle); LLM weights are `.gguf`/`.safetensors` only.
pub fn model_format_allowed(file: &str, url: &str) -> bool {
    let lower = |s: &str| s.to_ascii_lowercase();
    let (file, url) = (lower(file), lower(url));
    [".gguf", ".safetensors", ".onnx"].iter().any(|ext| {
        file.ends_with(ext) && url.split(['?', '#']).next().is_some_and(|u| u.ends_with(ext))
    }) && !file.contains(['/', '\\'])
}

pub fn is_sha256_hex(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// True only when the computed digest equals the pinned hash.
pub fn digest_matches(expected_hex: &str, actual: &[u8]) -> bool {
    is_sha256_hex(expected_hex) && actual.len() == 32 && hex(actual) == expected_hex
}

/// Hosts a download may contact. The first request must go to `huggingface.co`;
/// redirects may additionally reach the Hub's storage CDNs (LFS and Xet bridge).
pub fn host_allowed(host: &str, first_hop: bool) -> bool {
    let h = host.trim_end_matches('.').to_ascii_lowercase();
    if h == "huggingface.co" {
        return true;
    }
    if first_hop {
        return false;
    }
    if h == "cdn-lfs.huggingface.co" || h == "cas-bridge.xethub.hf.co" {
        return true;
    }
    // cdn-lfs-us-1.hf.co, cdn-lfs-eu-1.hf.co, cas-server/transfer hosts under xethub.hf.co
    let label_ok = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');
    if let Some(prefix) = h.strip_suffix(".hf.co") {
        if prefix.starts_with("cdn-lfs") && label_ok(prefix) {
            return true;
        }
        if let Some(sub) = prefix.strip_suffix(".xethub") {
            return label_ok(sub);
        }
        if let Some(sub) = prefix.strip_suffix(".cdn") {
            return !sub.is_empty() && sub.split('.').all(label_ok);
        }
    }
    false
}

/// Validate a parsed URL's pieces. `host` as printed by a URL parser (IPv6 keeps brackets).
pub fn check_url_parts(
    scheme: &str,
    username: &str,
    has_password: bool,
    host: Option<&str>,
    port: Option<u16>,
    first_hop: bool,
) -> Result<(), &'static str> {
    if scheme != "https" {
        return Err("Only https:// downloads are allowed.");
    }
    if !username.is_empty() || has_password {
        return Err("Addresses with embedded login details are not allowed.");
    }
    if port.is_some_and(|p| p != 443) {
        return Err("Only the standard https port (443) is allowed.");
    }
    let host = host.filter(|h| !h.is_empty()).ok_or("The address has no host.")?;
    if host.parse::<IpAddr>().is_ok() || host.starts_with('[') {
        return Err("Downloads by IP address are not allowed.");
    }
    if !host_allowed(host, first_hop) {
        return Err("That host is not an approved Hugging Face download host.");
    }
    Ok(())
}

pub fn is_redirect(status: u16) -> bool {
    matches!(status, 301 | 302 | 303 | 307 | 308)
}

/// The resolved-address check is shared with `safe_fetch` so both fetch paths
/// refuse exactly the same non-public ranges.
pub use crate::safe_fetch::policy::is_public_ip;

/// What to do with a leftover `.part` file before asking the server for bytes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ResumePlan {
    /// Nothing usable: truncate and start at byte 0.
    Fresh,
    /// Ask for `bytes=N-` and append.
    Resume(u64),
    /// Already the full size: skip the network, go straight to verification.
    Verify,
}

pub fn plan_resume(part_len: Option<u64>, total: u64) -> ResumePlan {
    match part_len {
        None | Some(0) => ResumePlan::Fresh,
        Some(n) if n > total => ResumePlan::Fresh,
        Some(n) if n == total => ResumePlan::Verify,
        Some(n) => ResumePlan::Resume(n),
    }
}

/// Parse `bytes START-END/TOTAL`.
pub fn parse_content_range(value: &str) -> Option<(u64, u64, u64)> {
    let rest = value.trim().strip_prefix("bytes ")?;
    let (range, total) = rest.split_once('/')?;
    let (start, end) = range.split_once('-')?;
    Some((start.trim().parse().ok()?, end.trim().parse().ok()?, total.trim().parse().ok()?))
}

/// Decide whether a final (non-redirect) response is acceptable, and from which
/// byte offset it writes. `offset` is how many bytes the part file already holds
/// (0 for a fresh request).
pub fn accept_response(
    status: u16,
    content_length: Option<u64>,
    content_range: Option<&str>,
    content_type: Option<&str>,
    offset: u64,
    total: u64,
) -> Result<u64, &'static str> {
    if content_type
        .map(|t| t.trim().to_ascii_lowercase())
        .is_some_and(|t| t.starts_with("text/") || t.contains("html") || t.contains("json"))
    {
        return Err("The server sent a web page instead of the model file.");
    }
    match status {
        200 => {
            if content_length.is_some_and(|n| n != total) {
                return Err("The server's file size does not match the expected model size.");
            }
            Ok(0) // a 200 to a Range request means the server ignored it: restart from zero
        }
        206 => {
            let (start, end, size) = parse_content_range(content_range.ok_or("The server sent a partial answer without a range.")?)
                .ok_or("The server sent an unreadable range.")?;
            if size != total || start != offset || end.checked_add(1) != Some(total) {
                return Err("The server resumed at the wrong place.");
            }
            if content_length.is_some_and(|n| n != total - start) {
                return Err("The server's partial size is inconsistent.");
            }
            Ok(start)
        }
        _ => Err("The server did not return the file."),
    }
}

/// Installed means: the final file has exactly the pinned size AND the sidecar
/// written after a successful verification records the pinned hash.
pub fn is_installed(spec: &ModelSpec, file_len: Option<u64>, sidecar: Option<&str>) -> bool {
    file_len == Some(spec.size) && sidecar.is_some_and(|s| s.trim() == spec.sha256)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn manifest_hashes_are_well_formed_and_ids_unique() {
        for m in MODELS {
            assert!(is_sha256_hex(m.sha256), "{}", m.id);
            assert!(m.size > 0 && m.file.ends_with(".gguf") && !m.file.contains('/') && !m.file.contains('\\'));
            assert!(check_url_parts("https", "", false, Some("huggingface.co"), None, true).is_ok());
            assert!(m.url.starts_with("https://huggingface.co/"));
        }
        assert_eq!(MODELS.len(), 2);
        assert_eq!(spec("deepseek-v4-pro-qwen3.5-9b").unwrap().id, MODELS[0].id);
        assert_eq!(spec("default").unwrap().id, MODELS[0].id, "escalation stays the 9B");
        assert_eq!(spec("qwen3.5-4b").unwrap().id, MODELS[1].id);
        assert_eq!(spec("fast").unwrap().id, MODELS[1].id, "routine profile is the always-on 4B");
        assert_eq!(spec("balanced").unwrap().id, MODELS[1].id);
        assert_eq!(spec("qwen3-0.6b-fast").unwrap().id, MODELS[1].id, "legacy fast profile maps to the 4B");
        assert!(spec("unknown-model-xyz").is_none());
        assert_eq!(slot_of(&MODELS[0]), "default");
        assert_eq!(slot_of(&MODELS[1]), "fast");
        assert_ne!(MODELS[0].id, MODELS[1].id);
        assert_ne!(MODELS[0].file, MODELS[1].file);
    }

    #[test]
    fn only_data_only_model_formats_are_allowed() {
        for m in MODELS {
            assert!(model_format_allowed(m.file, m.url), "{}", m.id);
        }
        assert!(model_format_allowed("w.safetensors", "https://huggingface.co/x/w.safetensors"));
        assert!(model_format_allowed("vad.onnx", "https://huggingface.co/x/vad.onnx"));
        // Pickle-family, executables and archives are never models here,
        // however they are dressed up (double extensions, query strings).
        for bad in ["m.pkl", "m.pt", "m.pth", "m.bin", "m.ckpt", "m.joblib", "m.exe", "m.zip", "m.tar.gz", "m.gguf.exe", "m.GGUF.pkl"] {
            assert!(!model_format_allowed(bad, &format!("https://huggingface.co/x/{bad}")), "{bad}");
            assert!(!model_format_allowed("m.gguf", &format!("https://huggingface.co/x/{bad}")), "url {bad}");
        }
        assert!(!model_format_allowed("../m.gguf", "https://huggingface.co/x/m.gguf"));
        assert!(!model_format_allowed("m.gguf", "https://huggingface.co/x/m.gguf.exe?dl=1"));
    }

    #[test]
    fn digest_comparison_is_exact() {
        // SHA-256 of the empty input.
        let empty = [
            0xe3, 0xb0, 0xc4, 0x42, 0x98, 0xfc, 0x1c, 0x14, 0x9a, 0xfb, 0xf4, 0xc8, 0x99, 0x6f, 0xb9, 0x24, 0x27, 0xae, 0x41, 0xe4, 0x64, 0x9b, 0x93, 0x4c, 0xa4, 0x95, 0x99,
            0x1b, 0x78, 0x52, 0xb8, 0x55,
        ];
        let want = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
        assert!(digest_matches(want, &empty));
        let mut bad = empty;
        bad[31] ^= 1;
        assert!(!digest_matches(want, &bad));
        assert!(!digest_matches(want, &empty[..31]));
        assert!(!digest_matches(&want.to_uppercase(), &empty), "pinned hashes are lower-case");
        assert!(!digest_matches("", &empty));
    }

    #[test]
    fn first_hop_is_huggingface_only_and_redirects_reach_known_cdns() {
        assert!(host_allowed("huggingface.co", true));
        assert!(!host_allowed("cdn-lfs.huggingface.co", true));
        assert!(!host_allowed("cas-bridge.xethub.hf.co", true));
        for h in ["huggingface.co", "cdn-lfs.huggingface.co", "cdn-lfs-us-1.hf.co", "cdn-lfs-eu-1.hf.co", "cas-bridge.xethub.hf.co", "transfer.xethub.hf.co", "us.aws.cdn.hf.co", "HUGGINGFACE.CO."] {
            assert!(host_allowed(h, false), "{h}");
        }
        for h in [
            "evilhuggingface.co", "huggingface.co.evil.com", "hf.co", "www.huggingface.co", "evil.hf.co", "cdn-lfs.evil.com", "xethub.hf.co", "a.b.xethub.hf.co",
            "cdn-lfs-.evil.hf.co.com", "cdn-lfs.hf.co.evil.com", "localhost", "", "github.com", "cdn-lfs/x.hf.co",
        ] {
            assert!(!host_allowed(h, false), "{h:?} must be refused");
        }
    }

    #[test]
    fn url_parts_refuse_http_credentials_ports_and_ip_literals() {
        assert!(check_url_parts("https", "", false, Some("huggingface.co"), Some(443), true).is_ok());
        assert!(check_url_parts("http", "", false, Some("huggingface.co"), None, true).is_err());
        assert!(check_url_parts("https", "u", false, Some("huggingface.co"), None, true).is_err());
        assert!(check_url_parts("https", "", true, Some("huggingface.co"), None, true).is_err());
        assert!(check_url_parts("https", "", false, Some("huggingface.co"), Some(8443), true).is_err());
        assert!(check_url_parts("https", "", false, Some("127.0.0.1"), None, false).is_err());
        assert!(check_url_parts("https", "", false, Some("[::1]"), None, false).is_err());
        assert!(check_url_parts("https", "", false, Some("169.254.169.254"), None, false).is_err());
        assert!(check_url_parts("https", "", false, None, None, true).is_err());
        assert!(check_url_parts("file", "", false, Some("huggingface.co"), None, true).is_err());
        assert!(check_url_parts("https", "", false, Some("evil.com"), None, false).is_err());
    }

    #[test]
    fn resolved_addresses_must_be_public() {
        for ip in ["127.0.0.1", "10.0.0.1", "192.168.1.1", "169.254.169.254", "100.100.100.200", "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1"] {
            assert!(!is_public_ip(ip.parse().unwrap()), "{ip}");
        }
        for ip in ["8.8.8.8", "13.224.0.1", "2606:4700::1111"] {
            assert!(is_public_ip(ip.parse().unwrap()), "{ip}");
        }
    }

    #[test]
    fn partial_files_resume_restart_or_go_straight_to_verification() {
        assert_eq!(plan_resume(None, 100), ResumePlan::Fresh);
        assert_eq!(plan_resume(Some(0), 100), ResumePlan::Fresh);
        assert_eq!(plan_resume(Some(40), 100), ResumePlan::Resume(40));
        assert_eq!(plan_resume(Some(100), 100), ResumePlan::Verify);
        assert_eq!(plan_resume(Some(101), 100), ResumePlan::Fresh, "an oversized part is garbage");
    }

    #[test]
    fn content_range_parsing() {
        assert_eq!(parse_content_range("bytes 40-99/100"), Some((40, 99, 100)));
        assert_eq!(parse_content_range(" bytes 0-0/1 "), Some((0, 0, 1)));
        for bad in ["", "bytes */100", "bytes 40-99", "items 1-2/3", "bytes a-b/c", "bytes 40-99/*"] {
            assert_eq!(parse_content_range(bad), None, "{bad}");
        }
    }

    #[test]
    fn responses_are_accepted_only_when_they_match_the_manifest() {
        // fresh 200 with the right length
        assert_eq!(accept_response(200, Some(100), None, Some("application/octet-stream"), 0, 100), Ok(0));
        // 200 without a length is allowed; the byte cap still applies while streaming
        assert_eq!(accept_response(200, None, None, None, 0, 100), Ok(0));
        // server ignored our Range and replied 200: restart from zero
        assert_eq!(accept_response(200, Some(100), None, None, 40, 100), Ok(0));
        // wrong size, error pages, other statuses
        assert!(accept_response(200, Some(101), None, None, 0, 100).is_err());
        assert!(accept_response(200, Some(100), None, Some("text/html; charset=utf-8"), 0, 100).is_err());
        assert!(accept_response(200, Some(100), None, Some("application/json"), 0, 100).is_err());
        for s in [204, 403, 404, 416, 500] {
            assert!(accept_response(s, Some(100), None, None, 0, 100).is_err(), "{s}");
        }
        // 206 resume
        assert_eq!(accept_response(206, Some(60), Some("bytes 40-99/100"), None, 40, 100), Ok(40));
        assert!(accept_response(206, Some(60), Some("bytes 41-99/100"), None, 40, 100).is_err(), "wrong start");
        assert!(accept_response(206, Some(50), Some("bytes 40-89/100"), None, 40, 100).is_err(), "stops early");
        assert!(accept_response(206, Some(60), Some("bytes 40-99/200"), None, 40, 100).is_err(), "wrong total");
        assert!(accept_response(206, Some(59), Some("bytes 40-99/100"), None, 40, 100).is_err(), "length lies");
        assert!(accept_response(206, Some(60), None, None, 40, 100).is_err(), "missing range");
        assert!(accept_response(206, Some(100), Some("bytes 0-99/100"), None, 40, 100).is_err(), "not where we asked");
    }

    #[test]
    fn installed_needs_exact_size_and_a_matching_sidecar() {
        let m = &MODELS[0];
        assert!(is_installed(m, Some(m.size), Some(m.sha256)));
        assert!(is_installed(m, Some(m.size), Some(&format!("{}\n", m.sha256))));
        assert!(!is_installed(m, Some(m.size - 1), Some(m.sha256)), "truncated");
        assert!(!is_installed(m, Some(m.size), None), "no verification record");
        assert!(!is_installed(m, Some(m.size), Some("0000000000000000000000000000000000000000000000000000000000000000")));
        assert!(!is_installed(m, None, Some(m.sha256)));
    }

    #[test]
    fn redirects_are_recognised() {
        for s in [301, 302, 303, 307, 308] { assert!(is_redirect(s)); }
        for s in [200, 206, 304, 404] { assert!(!is_redirect(s)); }
    }
}
