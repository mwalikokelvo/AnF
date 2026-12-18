//! AnF vault domain (shared).
//!
//! This crate holds the portable rules for projects, schema identity, and sync
//! revisions. Host-specific SQLCipher and keyring stay in the Windows and
//! Android hosts until a later step wires storage through this API.
//!
//! **Not ThingsBook.** Do not depend on `_core`.

pub mod related;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

/// Vault `meta.schema` value for contract v1.
pub const SCHEMA_VERSION: &str = "1";

/// SQL used to create an empty vault schema v1 (hosts may run this on SQLCipher).
pub const SCHEMA_SQL: &str = r#"
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,json TEXT NOT NULL,updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS versions(seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT NOT NULL,json TEXT NOT NULL,updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS versions_id ON versions(id,seq);
CREATE INDEX IF NOT EXISTS projects_updated ON projects(updated DESC);
CREATE VIRTUAL TABLE IF NOT EXISTS project_search USING fts5(id UNINDEXED,title,body,tokenize='unicode61');
"#;

/// Max version rows kept per project.
pub const MAX_VERSIONS_PER_PROJECT: usize = 20;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct Part {
    pub text: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct Turn {
    pub role: String,
    pub content: Vec<Part>,
    /// Phone-only speaker. Absent on desktop turns.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct Source {
    pub name: String,
    pub text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    #[serde(default)]
    pub pages: Vec<serde_json::Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reading: Option<serde_json::Value>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct Project {
    pub id: String,
    pub name: String,
    pub title: String,
    pub question: String,
    pub draft: String,
    pub history: Vec<Turn>,
    pub sources: Vec<Source>,
    pub memory: String,
    pub model: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct Snapshot {
    pub project: Project,
    pub revision: String,
}

pub fn id_valid(id: &str) -> bool {
    id.len() == 64 && id.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Validate project shape and limits (vault contract v1 + host rules).
fn is_valid_model(m: &str) -> bool {
    matches!(
        m,
        "deepseek-v4-pro-qwen3.5-9b"
            | "fast"
            | "balanced"
            | "default"
            | "local"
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
}

pub fn validate(p: &Project) -> Result<(), String> {
    if !id_valid(&p.id)
        || p.name.len() > 160
        || p.title.len() > 300
        || p.question.len() > 10_000
        || p.draft.len() > 2_000_000
        || p.memory.len() > 12_000
        || !is_valid_model(&p.model)
        || p.history.len() > 1000
        || p.sources.len() > 4
    {
        return Err(
            "Project is too large or invalid. Start a new project and keep the old one saved."
                .into(),
        );
    }
    if p.history.iter().any(|t| {
        !matches!(t.role.as_str(), "user" | "assistant")
            || t.content.len() != 1
            || t.content[0].text.len() > 2_000_000
            || !matches!(t.label.as_deref(), None | Some("pc") | Some("browser"))
    }) || p
        .sources
        .iter()
        .any(|s| s.text.len() > 2_000_000 || s.name.len() > 2000)
    {
        return Err("Project contains invalid conversation or sources.".into());
    }
    Ok(())
}

/// Clean project for sync hashing / wire (sync contract v1).
pub fn clean(mut p: Project, documents: bool) -> Project {
    if !documents {
        p.sources.clear();
    } else {
        for source in &mut p.sources {
            source.path = None;
        }
    }
    p
}

/// Lowercase hex SHA-256. Explicit encoding (not `{:x}`) so ids stay
/// byte-identical across sha2 releases; pinned by tests below.
pub fn sha256_hex(data: impl AsRef<[u8]>) -> String {
    use std::fmt::Write;
    let mut out = String::with_capacity(64);
    for b in Sha256::digest(data.as_ref()) {
        write!(out, "{b:02x}").expect("write to String");
    }
    out
}

pub fn revision(p: &Project, documents: bool) -> String {
    let cleaned = clean(p.clone(), documents);
    let bytes = serde_json::to_vec(&cleaned).expect("project serializes");
    sha256_hex(bytes)
}

pub fn snapshot(p: Project, documents: bool) -> Snapshot {
    let revision = revision(&p, documents);
    Snapshot {
        project: clean(p, documents),
        revision,
    }
}

pub fn conflict_id(id: &str, revision: &str) -> String {
    sha256_hex(format!("coucou-conflict-v1|{id}|{revision}"))
}

pub fn conflict_name(name: &str) -> String {
    let mut s = String::new();
    for c in name.chars() {
        if s.len() + c.len_utf8() > 125 {
            break;
        }
        s.push(c);
    }
    s + " (conflict copy)"
}

/// Bridge operation names (vault-bridge-v1). Hosts implement these.
pub mod ops {
    pub const STATUS: &str = "status";
    pub const BEGIN: &str = "begin";
    pub const COMMIT: &str = "commit";
    pub const PUT: &str = "put";
    pub const GET: &str = "get";
    pub const LIST: &str = "list";
    pub const VERSIONS: &str = "versions";
    pub const VERSION: &str = "version";
    pub const MIGRATION_PUT: &str = "migration_put";
    pub const MIGRATION_GET: &str = "migration_get";
    pub const RECOVERY: &str = "recovery";
    pub const RECOVER: &str = "recover";
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn draft_allows_two_megabytes_but_not_more() {
        let mut p = sample();
        p.draft = "x".repeat(2_000_000);
        assert!(validate(&p).is_ok(), "a two-megabyte draft is accepted");
        p.draft.push('x');
        assert!(validate(&p).is_err(), "one byte over the limit is refused");
    }

    fn sample() -> Project {
        Project {
            id: "a".repeat(64),
            name: "Phase 3 fixture".into(),
            title: "Fixture title".into(),
            question: "What is the vault schema version?".into(),
            draft: "Local draft text for contract tests.".into(),
            history: vec![
                Turn {
                    role: "user".into(),
                    content: vec![Part {
                        text: "Hello from the fixture.".into(),
                    }],
                    label: None,
                },
                Turn {
                    role: "assistant".into(),
                    content: vec![Part {
                        text: "Schema is 1.".into(),
                    }],
                    label: None,
                },
            ],
            sources: vec![Source {
                name: "note.txt".into(),
                text: "Short source text.".into(),
                path: Some("/tmp/secret".into()),
                pages: vec![],
                reading: None,
            }],
            memory: "".into(),
            model: "fast".into(),
        }
    }

    #[test]
    fn validates_sample() {
        validate(&sample()).unwrap();
    }

    #[test]
    fn clean_strips_paths_and_optional_sources() {
        let p = sample();
        let with_docs = clean(p.clone(), true);
        assert!(with_docs.sources[0].path.is_none());
        let no_docs = clean(p, false);
        assert!(no_docs.sources.is_empty());
    }

    #[test]
    fn revision_stable() {
        let p = sample();
        assert_eq!(revision(&p, true), revision(&p, true));
        assert_ne!(revision(&p, true), revision(&p, false));
    }

    #[test]
    fn conflict_helpers() {
        assert!(conflict_name(&"🙂".repeat(100)).len() <= 160);
        assert_eq!(conflict_id("a", "b"), conflict_id("a", "b"));
        assert_ne!(conflict_id("a", "b"), conflict_id("a", "c"));
    }

    #[test]
    fn sha256_hex_matches_known_vectors() {
        // FIPS 180-4 / NIST test vectors.
        assert_eq!(
            sha256_hex(""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(
            sha256_hex("abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            sha256_hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
        );
    }

    #[test]
    fn revision_and_conflict_ids_are_pinned() {
        // Golden values produced by the sha2 0.10 `{:x}` implementation.
        // They must never change: they are stored sync ids.
        let p = sample();
        assert_eq!(
            revision(&p, true),
            "596ce080d51ae378b57a306f138b3423590e7d89a5b42ab11eaa8107d94bad0a"
        );
        assert_eq!(
            revision(&p, false),
            "1cd980226c9de1233be094554b3dcb77cdc7285b937508ce2030d72f484c8e50"
        );
        assert_eq!(
            conflict_id("a", "b"),
            "473df6afd55337db6dc4dfd37a828eda57e11b37040e63df3a4d2f2c47275ff4"
        );
    }

    #[test]
    fn schema_constant() {
        assert_eq!(SCHEMA_VERSION, "1");
        assert!(SCHEMA_SQL.contains("CREATE TABLE IF NOT EXISTS projects"));
    }
}
