//! True streaming for live audio (internet radio). The head of the response
//! is validated exactly like `safe_fetch` (https only, public hosts only,
//! DNS-pinned, redirects re-validated, audio content type required), but the
//! body is handed to the caller chunk by chunk instead of being buffered
//! into one `Vec`. A live stream never ends, so the whole-body fetch in
//! `fetch.rs` (200 MB / 300 s cap) can never play one; this has no size cap
//! and no total timeout, only a per-chunk quiet timeout so a stalled stream
//! is declared dead instead of hanging forever.
use super::fetch::open_response;
use super::policy::Kind;
use bytes::Bytes;
use futures_util::Stream;
use futures_util::StreamExt;
use std::time::Duration;

/// How long a live stream may go quiet between chunks before it is declared
/// stalled. Radio at 128 kbps delivers a chunk roughly every second, so 20 s
/// of silence means the station is gone, not slow.
pub const STREAM_CHUNK_TIMEOUT_SECS: u64 = 20;

/// The validated head of a live audio stream. The caller needs the content
/// type before the first chunk so it can pick the right media format.
pub struct StreamHead {
    pub final_url: String,
    pub content_type: String,
}

/// Validate the URL and open the stream. Returns the head plus the
/// still-open response; no body byte has been read yet.
pub async fn open_audio_stream(url: &str) -> Result<(StreamHead, reqwest::Response), String> {
    let opened = open_response(url, Kind::Audio).await?;
    Ok((
        StreamHead { final_url: opened.final_url, content_type: opened.content_type },
        opened.response,
    ))
}

/// Pump a live response to the caller, one chunk at a time. `on_chunk`
/// returns false to stop early (for example when the webview went away).
/// Ends Ok when the server closes the stream, Err when a chunk errors or
/// the stream goes quiet for longer than `chunk_timeout`.
pub async fn pump_audio_stream<S, E, F>(
    mut stream: S,
    chunk_timeout: Duration,
    mut on_chunk: F,
) -> Result<(), String>
where
    S: Stream<Item = Result<Bytes, E>> + Unpin,
    E: std::fmt::Display,
    F: FnMut(Bytes) -> bool,
{
    loop {
        let next = tokio::time::timeout(chunk_timeout, stream.next())
            .await
            .map_err(|_| "The live stream went quiet and was stopped.".to_string())?;
        match next {
            None => return Ok(()),
            Some(Err(e)) => return Err(format!("The live stream stopped early: {e}")),
            Some(Ok(chunk)) => {
                if !chunk.is_empty() && !on_chunk(chunk) {
                    return Err("The live stream was stopped.".to_string());
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use futures_util::stream;

    fn block_on<F: std::future::Future>(f: F) -> F::Output {
        tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap().block_on(f)
    }

    #[test]
    fn open_audio_stream_refuses_unsafe_urls_without_touching_the_network() {
        for url in [
            "http://example.com/stream",
            "https://127.0.0.1/stream",
            "https://localhost/stream",
            "https://169.254.169.254/stream",
            "https://user@example.com/stream",
            "https://[fd00:ec2::254]/stream",
            "not a url",
            "",
        ] {
            assert!(block_on(open_audio_stream(url)).is_err(), "{url} must be refused");
        }
    }

    #[test]
    fn pump_passes_chunks_through_in_order() {
        let chunks: Vec<Result<Bytes, String>> = vec![
            Ok(Bytes::from_static(b"aa")),
            Ok(Bytes::from_static(b"")),
            Ok(Bytes::from_static(b"bbb")),
        ];
        let mut got: Vec<u8> = Vec::new();
        let out = block_on(pump_audio_stream(
            stream::iter(chunks),
            Duration::from_secs(5),
            |c: Bytes| {
                got.extend_from_slice(&c);
                true
            },
        ));
        assert!(out.is_ok());
        assert_eq!(got, b"aabbb");
    }

    #[test]
    fn pump_reports_a_mid_stream_error() {
        let chunks: Vec<Result<Bytes, String>> =
            vec![Ok(Bytes::from_static(b"aa")), Err("boom".to_string())];
        let mut got: Vec<u8> = Vec::new();
        let out = block_on(pump_audio_stream(
            stream::iter(chunks),
            Duration::from_secs(5),
            |c: Bytes| {
                got.extend_from_slice(&c);
                true
            },
        ));
        assert!(out.is_err());
        assert_eq!(got, b"aa");
    }

    #[test]
    fn pump_stops_when_the_consumer_says_so() {
        let chunks: Vec<Result<Bytes, String>> = vec![
            Ok(Bytes::from_static(b"aa")),
            Ok(Bytes::from_static(b"bbb")),
            Ok(Bytes::from_static(b"cc")),
        ];
        let mut got: Vec<u8> = Vec::new();
        let out = block_on(pump_audio_stream(
            stream::iter(chunks),
            Duration::from_secs(5),
            |c: Bytes| {
                got.extend_from_slice(&c);
                false
            },
        ));
        assert!(out.is_err());
        assert_eq!(got, b"aa");
    }

    #[test]
    fn pump_times_out_on_a_quiet_stream() {
        let pending = stream::pending::<Result<Bytes, String>>();
        let out = block_on(pump_audio_stream(pending, Duration::from_millis(50), |_| true));
        assert!(out.is_err());
        assert!(out.unwrap_err().contains("went quiet"));
    }
}
