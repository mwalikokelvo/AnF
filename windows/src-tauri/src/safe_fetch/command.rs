//! Tauri commands the webview calls instead of `fetch()` for user-entered hosts.
use super::{
    fetch::fetch,
    policy::Kind,
    stream::{open_audio_stream, pump_audio_stream, STREAM_CHUNK_TIMEOUT_SECS},
};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::ipc::Channel;
use tauri::Manager;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TextResponse {
    pub final_url: String,
    pub content_type: String,
    pub body: String,
}

/// Fetch a feed or small JSON/XML document. `kind` is "feed" (default) or "json".
#[tauri::command]
pub async fn safe_fetch_text(url: String, kind: Option<String>) -> Result<TextResponse, String> {
    let kind = match kind.as_deref() {
        None => Kind::Feed,
        Some(k) => Kind::parse(k)
            .filter(|k| *k == Kind::Feed || *k == Kind::Playlist || *k == Kind::Captions)
            .ok_or("Unsupported fetch kind.")?,
    };
    let got = fetch(&url, kind).await?;
    Ok(TextResponse {
        final_url: got.final_url,
        content_type: got.content_type,
        body: String::from_utf8_lossy(&got.body).into_owned(),
    })
}

/// Fetch a podcast enclosure as raw bytes (audio content types only, size capped).
#[tauri::command]
pub async fn safe_fetch_audio(url: String) -> Result<tauri::ipc::Response, String> {
    let got = fetch(&url, Kind::Audio).await?;
    Ok(tauri::ipc::Response::new(got.body))
}

/// Fetch cover art as raw bytes (image content types only, size capped).
#[tauri::command]
pub async fn safe_fetch_image(url: String) -> Result<tauri::ipc::Response, String> {
    let got = fetch(&url, Kind::Image).await?;
    Ok(tauri::ipc::Response::new(got.body))
}

/// Fetch an EPUB/PDF book file as raw bytes (document content types only, size capped).
#[tauri::command]
pub async fn safe_fetch_document(url: String) -> Result<tauri::ipc::Response, String> {
    let got = fetch(&url, Kind::Document).await?;
    Ok(tauri::ipc::Response::new(got.body))
}

/// One chunk of a live radio stream, sent over the channel as it arrives.
/// `data` carries raw audio bytes; `end` means the server closed the
/// stream; `error` carries the reason the stream stopped.
#[derive(Serialize, Clone)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum RadioStreamMessage {
    Data { bytes: Vec<u8> },
    End,
    Error { message: String },
}

/// What `radio_stream` returns once the station has answered: the stream id
/// (for `radio_stream_stop`), the audio content type the station sent, and
/// the final URL after redirects.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RadioStreamInfo {
    pub id: u64,
    pub content_type: String,
    pub final_url: String,
}

/// Live radio streams in flight, by the id `radio_stream` returned. The
/// abort handle lets the webview stop a station the moment it moves on.
#[derive(Default)]
pub struct RadioStreams {
    pub tasks: Mutex<HashMap<u64, tokio::task::AbortHandle>>,
}

static NEXT_RADIO_STREAM_ID: AtomicU64 = AtomicU64::new(1);

/// Start a live internet radio stream. The URL is validated exactly like
/// `safe_fetch_audio` (https only, public hosts only, audio content type
/// required), but the body is streamed to the webview chunk by chunk over
/// the channel instead of being downloaded first — a live stream never ends,
/// so the whole-file download can never play one. Returns as soon as the
/// station answers; chunks keep flowing until the stream ends, errors, or
/// `radio_stream_stop` is called.
#[tauri::command]
pub async fn radio_stream(
    app: tauri::AppHandle,
    url: String,
    channel: Channel<RadioStreamMessage>,
) -> Result<RadioStreamInfo, String> {
    let (head, response) = open_audio_stream(&url).await?;
    let id = NEXT_RADIO_STREAM_ID.fetch_add(1, Ordering::Relaxed);
    let byte_stream = response.bytes_stream();
    let app_for_task = app.clone();
    let task = tokio::spawn(async move {
        let outcome = pump_audio_stream(byte_stream, Duration::from_secs(STREAM_CHUNK_TIMEOUT_SECS), |chunk| {
            channel.send(RadioStreamMessage::Data { bytes: chunk.to_vec() }).is_ok()
        })
        .await;
        match outcome {
            Ok(()) => {
                let _ = channel.send(RadioStreamMessage::End);
            }
            Err(message) => {
                let _ = channel.send(RadioStreamMessage::Error { message });
            }
        }
        if let Some(streams) = app_for_task.try_state::<RadioStreams>() {
            if let Ok(mut tasks) = streams.tasks.lock() {
                tasks.remove(&id);
            }
        }
    });
    if let Some(streams) = app.try_state::<RadioStreams>() {
        if let Ok(mut tasks) = streams.tasks.lock() {
            tasks.insert(id, task.abort_handle());
        }
    }
    Ok(RadioStreamInfo { id, content_type: head.content_type, final_url: head.final_url })
}

/// Stop a live radio stream started by `radio_stream`. Returns true when a
/// stream with that id was running.
#[tauri::command]
pub fn radio_stream_stop(app: tauri::AppHandle, id: u64) -> bool {
    let Some(streams) = app.try_state::<RadioStreams>() else { return false };
    let Ok(mut tasks) = streams.tasks.lock() else { return false };
    match tasks.remove(&id) {
        Some(handle) => {
            handle.abort();
            true
        }
        None => false,
    }
}
