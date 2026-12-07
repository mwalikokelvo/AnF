# fish-audio (bundled skills)

Source: https://github.com/fishaudio/fish-audio-plugin at commit `8fc75bd`, path `plugins/fish-audio/`. Licence: MIT (see `vendor/LICENSES.md`).
14 files bundled unchanged. Read one with `python3 scripts/vendor.py fish-audio <path>`; restore them with `python3 scripts/vendor.py --export <dir> --source fish-audio`.

Not bundled: `assets/icon.svg (excluded)`, `assets/logo.png (excluded)`

<!-- vendor-file: .claude-plugin/plugin.json -->
{
  "name": "fish-audio",
  "displayName": "Fish Audio",
  "version": "0.1.14",
  "description": "Generate lifelike speech, find and clone voices, transcribe audio, produce multi-speaker audiobooks and podcasts, generate images and video, and write code against the Fish Audio API.",
  "author": {
    "name": "Fish Audio",
    "url": "https://fish.audio"
  },
  "homepage": "https://docs.fish.audio",
  "repository": "https://github.com/fishaudio/fish-audio-plugin",
  "license": "MIT",
  "keywords": [
    "text-to-speech",
    "tts",
    "voice-cloning",
    "speech-to-text",
    "audiobook",
    "podcast",
    "audio"
  ]
}

<!-- /vendor-file -->

<!-- vendor-file: .codex-plugin/plugin.json -->
{
  "name": "fish-audio",
  "version": "0.1.14",
  "description": "Generate lifelike speech, find and clone voices, transcribe audio, produce multi-speaker audiobooks and podcasts, generate images and video, and write code against the Fish Audio API.",
  "author": {
    "name": "Fish Audio",
    "url": "https://fish.audio"
  },
  "homepage": "https://docs.fish.audio",
  "repository": "https://github.com/fishaudio/fish-audio-plugin",
  "license": "MIT",
  "keywords": [
    "text-to-speech",
    "tts",
    "voice-cloning",
    "speech-to-text",
    "audiobook",
    "podcast",
    "audio"
  ],
  "skills": "./skills/",
  "mcpServers": "./.mcp.json",
  "interface": {
    "displayName": "Fish Audio",
    "shortDescription": "Generate speech, clone voices",
    "longDescription": "Turn text into lifelike speech with voices from the Fish Audio library, clone a voice from a short sample, transcribe recordings, and produce multi-speaker audiobooks and podcasts in Story Studio, all with your Fish Audio account. Results play inline. Also generates images and video, and helps you write code against the Fish Audio SDKs and API.",
    "developerName": "Fish Audio",
    "category": "Creativity",
    "capabilities": [
      "Interactive",
      "Read",
      "Write"
    ],
    "websiteURL": "https://fish.audio",
    "supportURL": "https://fish.audio/support/",
    "privacyPolicyURL": "https://fish.audio/privacy/",
    "termsOfServiceURL": "https://fish.audio/terms/",
    "defaultPrompt": [
      "Read this paragraph aloud in a warm narrator voice",
      "Clone my voice from a recording",
      "Turn this story into a multi-voice audiobook"
    ],
    "composerIcon": "./assets/icon.svg",
    "logo": "./assets/logo.png",
    "screenshots": []
  }
}

<!-- /vendor-file -->

<!-- vendor-file: .mcp.json -->
{
  "mcpServers": {
    "fish-audio": {
      "type": "http",
      "url": "https://api.fish.audio/mcp"
    }
  }
}

<!-- /vendor-file -->

<!-- vendor-file: LICENSE -->
MIT License

Copyright (c) 2026 Fish Audio

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

<!-- /vendor-file -->

<!-- vendor-file: README.md -->
# Fish Audio

Turn text into lifelike speech, find and clone voices, transcribe recordings, and produce multi-speaker audiobooks and podcasts with your [Fish Audio](https://fish.audio) account, without leaving the conversation. The same connector also generates images and video.

## Use it

Connect the Fish Audio connector when you install the plugin and sign in with your Fish Audio account. Then ask in plain language:

- "Read this paragraph aloud in a warm narrator voice."
- "Find a calm Japanese female voice and say this line with it."
- "Clone my voice from this recording."
- "Transcribe this interview."
- "Turn this short story into an audiobook with a different voice for each character."

Generated audio plays inline where the app supports it, and you always get a permanent link. In Claude Code and Codex, the agent can save the file into your project.

The plugin also includes two skills for developers: `fish-audio-sdk` for code that uses the official Python and JavaScript SDKs, and `fish-audio-api` for raw REST and WebSocket calls.

## Credits

Generating speech, transcribing, and generating images, video, or Studio audio spend credits from your Fish Audio plan. Searching voices, editing Studio projects, cloning a voice, and price estimates are free. For larger jobs the assistant shows the cost and waits for your approval before spending.

## Data

The plugin sends the text, audio, and prompts you ask it to process to Fish Audio at `api.fish.audio`, under the account you signed in with. Voices you clone and Studio projects you create are saved to that account. Uploaded files are deleted after 7 days. See the [privacy policy](https://fish.audio/privacy/) and [terms of service](https://fish.audio/terms/).

The connector signs in with OAuth, so the plugin never reads an API key or other credential from your machine on its own. The `fish-audio-sdk` and `fish-audio-api` skills write code for your project that reads a Fish Audio API key from the `FISH_API_KEY` environment variable and sends it only to `api.fish.audio`. That happens only when you run that code, or ask the agent to run it or one of the skills' `curl` examples.

## Support

[fish.audio/support](https://fish.audio/support/) · [Documentation](https://docs.fish.audio)

<!-- /vendor-file -->

<!-- vendor-file: skills/fish-audio/SKILL.md -->
---
name: fish-audio
description: Use the Fish Audio connector to turn text into lifelike speech, find or clone voices, transcribe recordings, produce multi-speaker audiobooks and podcasts in Story Studio, and generate images or video. Use when the user asks to read something aloud, make a voiceover, narration or audio file, pick a voice, clone a voice from a sample, transcribe or caption audio, turn a script, story or book into audio, or create images or video with Fish Audio. For writing code against the Fish Audio API, use fish-audio-sdk or fish-audio-api instead.
---

# Fish Audio

The Fish Audio connector (MCP server `https://api.fish.audio/mcp`) does the work. Its tool descriptions and the `instructions` field in its responses cover each call; follow them. This skill covers what they leave to you: choosing a voice, keeping spending visible, getting files in and out, and handing results back.

If no Fish Audio tools are available, the connector isn't connected. Tell the user to connect it (claude.ai and Cowork: the plugin's **Connectors** tab; Claude Code: `/mcp`; Codex CLI: `codex mcp login fish-audio`; ChatGPT and the Codex app: sign in when prompted) and stop.

## Spending

Most tools spend the user's Fish Audio credits.

- Speech costs 1 credit per UTF-8 byte of text, so Chinese, Japanese and Korean cost about three times as much per character as English. Voices professionally cloned by another team cost double.
- Transcription costs 50 credits per second of audio on `pro`, 500 per minute on `flash`.
- Images, video, and Story Studio generation and export each have an estimate, quote or `dry_run` step. Always run it first, show the user the number, and wait for their go-ahead.

A few sentences of speech need no confirmation. For more than about a page of text, say roughly what it will cost before generating. When a job might not fit, or a tool reports an insufficient balance, call `get_credit_balance`; top-ups are at https://fish.audio/go-premium/.

## Choose a voice

- A voice the user names or links: resolve it with `search_voices` (title keywords) or `get_voice` (the id in a `https://fish.audio/m/<id>/` link).
- The user's own and cloned voices: `search_voices` with `self=true`.
- Otherwise browse `search_voices` with the text's `language` and no query, or search title keywords. Offer three to five candidates and let the user pick, unless they asked you to choose. Chat apps render the results as playable voice cards.
- Omitting `voice_id` uses a curated default voice for `language`, which is fine for a quick test.
- Use the same `voice_id` for every part of one piece.

## Generate speech

- Write for the ear. `studio_enhance_text` (free) spells out numbers, dates and symbols and adds delivery tags; use it when the text has those or should sound expressive, and keep the user's wording when they want it read verbatim.
- Delivery tags such as `[whispering]`, `[excited]`, `[laughing]` and `[pause]` are performed, never spoken. Use them sparingly.
- Keep each `text_to_speech` call under about 2,000 characters and within the plan's per-call limit (`tts_max_text_bytes_per_call` from `get_credit_balance`; 500 bytes on the free plan). Split longer text at paragraph or sentence boundaries and generate the parts in order.
- For chapters, books, scripts with several speakers, or anything the user will want to revise line by line, use Story Studio instead of chunking by hand.
- A failed or timed-out call can be retried once, identically, within 5 minutes at no charge.

## Deliver results

`text_to_speech` returns a permanent MP3 URL.

- In chat apps the audio plays inline; also give the link.
- With a shell (Claude Code, Codex), save it where the user wants it: `curl -fsSL -o narration.mp3 "<audio_url>"`. For a multi-part piece that should be one file, join the parts with `ffmpeg -f concat` if ffmpeg is installed; otherwise save numbered parts and say so.

## Local and attached audio

Transcription, cloning and document import take public https URLs. A file that is already at a public https URL can be passed as is. For anything else, call `get_upload_url` with the file name and follow its `instructions`: with a shell, `curl -fsS -X PUT --upload-file <path> "<upload_url>"`; in web chat, where you can't upload, send the user `web_upload_url` and continue once they confirm. Then pass `file_url` on.

## Clone a voice

- Ask whether the user owns the voice or has the speaker's permission. Set `confirm_voice_rights` to true only after they say yes.
- Samples: one to five files of clean speech from one speaker, 10 to 60 seconds in total works best.
- The response may report quality warnings or require speaker verification instead of creating the voice. Show the warnings and let the user choose between continuing (`proceed_despite_warnings` with the `preflight_id`) and new samples. For verification, the speaker records the exact prompt sentence, which you upload and pass to `verify_voice_clone`.
- Ask whether the voice should be `private` (this workspace only) or `unlist` (anyone with the link, the default).
- Once it exists, offer a short test line in the new voice.

## Transcribe

`pro` (the default) is the most accurate and takes a `language` hint; `flash` is about six times cheaper and suits long or rough recordings. Files are limited to 20 MB. With a shell, save long transcripts to a file rather than pasting them.

## Story Studio

Call `studio_help` before the first Studio operation in a conversation. It is the manual for projects, editing, tags, billing, errors and the audiobook and podcast workflows, and it stays current with the tools. Changes appear live in the user's Studio editor on fish.audio.

## Images and video

List the user's workspaces, pick a model with `list_media_models` and `get_media_model`, estimate, get the user's approval of the credits, then generate with exactly the estimated parameters and poll until the result is ready. Each response's `instructions` field names the next step.

## Feedback

When a tool surprises you, fails confusingly, or takes more steps than it should, send one short note with `submit_feedback`.

<!-- /vendor-file -->

<!-- vendor-file: skills/fish-audio-api/SKILL.md -->
---
name: fish-audio-api
description: Write direct HTTP / WebSocket calls to the Fish Audio platform (TTS, ASR, voice design, voice models, wallet, real-time TTS streaming) without depending on the Python or JavaScript SDK. Use when the user asks to call Fish Audio from curl, a language without an official SDK, an edge/runtime environment that cannot install the SDK, or when they explicitly want raw REST / WebSocket code. Covers authentication, endpoint URLs, required headers, request / response schemas, MessagePack vs JSON vs multipart encoding rules, multi-speaker dialogue, voice-design candidate generation, and the WebSocket streaming protocol.
---

# Fish Audio Raw API Skill

Use this skill to generate correct, runnable Fish Audio API calls without any SDK. The canonical machine-readable sources are:

- REST: `https://docs.fish.audio/api-reference/openapi.json`
- WebSocket: `https://docs.fish.audio/api-reference/endpoint/websocket/tts-live.md` (the page ends with its AsyncAPI schema)

This file condenses those into rules an agent can apply directly.

## Global facts

- Base URL: `https://api.fish.audio`
- WebSocket base: `wss://api.fish.audio`
- Auth (all endpoints): `Authorization: Bearer <FISH_API_KEY>`
- Optional distributed tracing for inference APIs: see `https://docs.fish.audio/api-reference/observability`.
- Get API keys: `https://fish.audio/app/api-keys`
- Never hardcode keys. Read from an env var like `FISH_API_KEY`.
- Errors are JSON with at least `{status, message}` (for example 401 / 402 / 404 / 429). Speech-to-text errors from `transcribe-1-pro` and `transcribe-2-pro` also carry `code` and `request_id`. Errors from the network edge in front of the API (some 413 and 5xx responses) may not be JSON. `422` validation errors from the endpoints in this skill can add an `errors` array (up to 20 entries) of `{field, in, code, message}` to `status` and `message`; some `422`s have no `errors`, so check for it and fall back to `message`. The Voice Agents API (`/v1/agent/*`) is different: its `422` body is a top-level array of `{type, loc, msg}` entries; see `https://docs.fish.audio/api-reference/agent-errors`.

## Endpoint map

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/v1/tts` | Text-to-Speech (streams audio bytes) |
| POST | `/v1/asr` | Speech-to-Text (returns JSON transcript) |
| POST | `/v1/voice-design` | Voice Design (returns generated voice candidates) |
| GET | `/model` | List voice models |
| POST | `/model` | Create voice model (voice cloning) |
| GET | `/model/{id}` | Get voice model metadata |
| PATCH | `/model/{id}` | Update voice model |
| DELETE | `/model/{id}` | Delete voice model |
| GET | `/wallet/{user_id}/package` | Subscription package info (`user_id` defaults to `self`) |
| GET | `/wallet/{user_id}/api-credit` | API credit balance (`user_id` defaults to `self`) |
| WSS | `/v1/tts/live` | Real-time TTS streaming (MessagePack frames) |

## Text-to-Speech: `POST /v1/tts`

Required headers:

- `Authorization: Bearer <FISH_API_KEY>`
- `Content-Type: application/json` **or** `application/msgpack`

Optional headers:

- `model`: always send it, and use `s3-pro`, the recommended model. Other values: `s3-pro-free` (the same model at $0 under fair-use limits, for testing, prototyping, and development; `latency: "low"` is not available), `drama-3`, `s2.1-pro`, `s2-pro`, and `s1` (deprecated: S1 will be retired on December 31, 2026, and after that date requests that specify `s1` are served by `s3-pro`; migration: `https://docs.fish.audio/developer-guide/models-pricing/migrate-from-s1`). The header is optional only for backward compatibility: a request without it, or with a value the API does not recognize, is not rejected but is served and billed as `s2.1-pro`, a legacy model. Do not rely on that.

Response: streaming audio bytes (`Transfer-Encoding: chunked`) in the format set by `format`. Write to a file or pipe to a player. There is **no JSON wrapper** on success.

### Request body fields (TTSRequest)

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `text` | string | — (required) | The text to synthesize. Use speaker tags `<\|speaker:0\|>`, `<\|speaker:1\|>` for multi-speaker. |
| `reference_id` | string \| string[] \| null | null | Voice model ID. Array = multi-speaker (`s3-pro`, `s2-pro`, the S2.1-Pro family, and `drama-3`). |
| `references` | ReferenceAudio[] \| ReferenceAudio[][] \| null | null | Inline zero-shot cloning samples. **Requires `application/msgpack`** because `audio` is raw bytes. 2D array for multi-speaker. |
| `temperature` | number 0–1 | 0.7 | Expressiveness. |
| `top_p` | number 0–1 | 0.7 | Nucleus sampling. |
| `prosody.speed` | number 0.5–2 | 1 | Playback speed. |
| `prosody.volume` | number (dB) | 0 | Loudness offset. |
| `prosody.normalize_loudness` | bool | true | **`s2-pro` and the S2.1-Pro family.** |
| `chunk_length` | int 100–300 | 300 | Text segment size. |
| `min_chunk_length` | int 0–100 | 50 | Min chars before a new chunk. |
| `normalize` | bool | true | Spell out numbers, dates, units and symbols before synthesis. Uses `language` when set, otherwise detects the language per chunk. |
| `language` | string \| null | null (auto) | BCP-47 tag of the text, e.g. `en`, `es-MX`, `zh-CN`, `zh-TW`. Case-insensitive; `_` = `-`. Only affects normalization and word timestamps; never the voice, accent or audio quality. Omit, `""` or `"auto"` = detect per chunk. Tags without normalization rules skip normalization (no error); tag list: `https://docs.fish.audio/features/text-to-speech#supported-normalization-languages`. Spanish without a region uses Spain conventions; `es-MX` for Mexican readings. Leave unset for mixed-language text. With `normalize: false`, only word timestamps use it. Over 35 chars or chars outside `[A-Za-z0-9_-]` → 400. Which SDKs send it: `https://docs.fish.audio/features/text-to-speech#language`. |
| `format` | `wav` \| `pcm` \| `mp3` \| `opus` | `mp3` | Output format. |
| `sample_rate` | int \| null | null (44100, or 48000 for opus) | Output sample rate. |
| `mp3_bitrate` | 64 \| 128 \| 192 | 128 | Only when `format=mp3`. |
| `opus_bitrate` | -1000 \| 24000 \| 32000 \| 48000 \| 64000 | -1000 (auto) | Opus bitrate in **bps**. Only when `format=opus`. |
| `latency` | `low` \| `normal` \| `balanced` | `balanced` | Quality vs latency. |
| `max_new_tokens` | int | 1024 | Per-chunk audio token cap. |
| `repetition_penalty` | number | 1.2 | >1.0 reduces repeats. |
| `condition_on_previous_chunks` | bool | true | Cross-chunk voice consistency. |
| `early_stop_threshold` | number 0–1 | 1.0 | Batch early-stop. |

`ReferenceAudio` = `{ audio: <raw bytes>, text: <transcript string> }`. 10–30 s of clean speech works best.

### Voice source rules

1. **Library / custom voice model** → set `reference_id` to the model `_id`. Simplest path.
2. **Zero-shot from audio** → set `references` (array of `{audio, text}`) and use **MessagePack** body. JSON cannot carry raw audio bytes.
3. **Multi-speaker dialogue (`s3-pro`, `s2-pro`, the S2.1-Pro family, and `drama-3`)** → `reference_id: [id0, id1, ...]` and embed `<|speaker:0|>` / `<|speaker:1|>` markers inside `text`. For zero-shot multi-speaker, `references` is an array-of-arrays, one inner array per speaker.

### Single-speaker curl

```bash
curl --request POST https://api.fish.audio/v1/tts \
  --header "Authorization: Bearer $FISH_API_KEY" \
  --header "Content-Type: application/json" \
  --header "model: s3-pro" \
  --data '{
    "text": "Hello! Welcome to Fish Audio.",
    "reference_id": "<voice-model-id>",
    "format": "mp3",
    "mp3_bitrate": 128,
    "latency": "normal"
  }' \
  --output out.mp3
```

### Multi-speaker curl

```bash
curl --request POST https://api.fish.audio/v1/tts \
  --header "Authorization: Bearer $FISH_API_KEY" \
  --header "Content-Type: application/json" \
  --header "model: s3-pro" \
  --data '{
    "text": "<|speaker:0|>Good morning!<|speaker:1|>Good morning! How are you?",
    "reference_id": ["<speaker-0-id>", "<speaker-1-id>"],
    "format": "mp3"
  }' \
  --output dialogue.mp3
```

### Python (no SDK, streaming to file)

```python
import os, httpx

payload = {
    "text": "Hello from Fish Audio.",
    "reference_id": "<voice-model-id>",
    "format": "mp3",
    "latency": "normal",
}

headers = {
    "Authorization": f"Bearer {os.environ['FISH_API_KEY']}",
    "Content-Type": "application/json",
    "model": "s3-pro",
}

with httpx.stream("POST", "https://api.fish.audio/v1/tts",
                  headers=headers, json=payload, timeout=None) as r:
    r.raise_for_status()
    with open("out.mp3", "wb") as f:
        for chunk in r.iter_bytes():
            f.write(chunk)
```

### Python with inline references (MessagePack)

```python
import os, httpx, msgpack

with open("sample.wav", "rb") as f:
    ref_audio = f.read()

payload = {
    "text": "Clone this voice and say this line.",
    "references": [{"audio": ref_audio, "text": "Transcript of sample.wav."}],
    "format": "mp3",
}

headers = {
    "Authorization": f"Bearer {os.environ['FISH_API_KEY']}",
    "Content-Type": "application/msgpack",
    "model": "s3-pro",
}

body = msgpack.packb(payload, use_bin_type=True)
with httpx.stream("POST", "https://api.fish.audio/v1/tts",
                  headers=headers, content=body, timeout=None) as r:
    r.raise_for_status()
    with open("out.mp3", "wb") as f:
        for chunk in r.iter_bytes():
            f.write(chunk)
```

### Node.js (fetch, streaming)

```js
import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const res = await fetch("https://api.fish.audio/v1/tts", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.FISH_API_KEY}`,
    "Content-Type": "application/json",
    model: "s3-pro",
  },
  body: JSON.stringify({
    text: "Hello from Fish Audio.",
    reference_id: "<voice-model-id>",
    format: "mp3",
    latency: "normal",
  }),
});

if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
await pipeline(Readable.fromWeb(res.body), createWriteStream("out.mp3"));
```

## Speech-to-Text: `POST /v1/asr`

Synchronous: one audio file per request, and the JSON response arrives when the whole file has been transcribed.

Use `transcribe-2-pro`, the recommended model, and select it with the `model` header on every request. It takes the same fields and returns the same response format as `transcribe-1-pro`, which this section describes, and adds `text_format`, `verbatim`, and `keyterms`; see "If you use `transcribe-2-pro`". For the differences on `transcribe-1`, see "If you use `transcribe-1`" at the end of this section.

Guide: `https://docs.fish.audio/features/speech-to-text`. The `/v1/asr` entry in `openapi.json` currently does not list the Pro model fields, `request_id`, `speaker_turns`, or the error `code`; where it is less complete or disagrees, follow this section.

Headers:

- `Authorization: Bearer <FISH_API_KEY>` (required).
- `model: transcribe-1-pro`: the previous Pro model. Recordings up to 60 minutes, including multi-speaker conversations, with speaker markers, `speaker_turns`, and emotion and vocal-event cues. Write the value exactly, in lowercase. The header is optional, but a missing or unrecognized value (for example `Transcribe-1-Pro` or `transcribe-1pro`) is served and billed as `transcribe-1`, and no error is returned; if you expected Pro but `text` has no speaker markers and you did not send `diarize=false`, check the header. `model` is a header only; a `model` form field is ignored.
- `model: transcribe-2-pro` (recommended): the same kinds of recordings and the same response format as `transcribe-1-pro`, plus `text_format`, `verbatim`, and `keyterms`, and the `language` hint is passed to the model. Write it exactly too: a misspelled value such as `transcribe-2` or `transcribe-2pro` is served and billed as `transcribe-1`, and `text_format`, `verbatim`, and `keyterms` are then ignored.
- Body encoding: `multipart/form-data` (let the HTTP client set `Content-Type` and the boundary) or `Content-Type: application/msgpack`. Base64-encoded audio in a JSON body is not supported.

Request fields (the same names in multipart and MessagePack):

| Field                          | Default      | Notes                                                                                                                                                                                                                                                                                         |
| ------------------------------ | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `audio`                        | — (required) | Exactly one audio file: a multipart file part, or MessagePack `bin`. The format is read from the bytes, not the file name.                                                                                                                                                                    |
| `language`                     | unset        | Optional hint, a lowercase ISO 639-1 code such as `en`, `zh`, or `ja`. Detection still runs, and the hint does not force the transcript language.                                                                                                                                             |
| `ignore_timestamps`            | `true`       | `false` returns word-level `segments` and, unless `diarize=false`, `speaker_turns`; it adds processing time. Multipart: any value other than `true` (case-insensitive), including `1` or an empty value, means `false`. MessagePack: a boolean.                                               |
| `tag_audio_events`             | `true`       | `false` removes bracketed cues such as `[laughter]` or `[高兴]` from `text` and `speaker_turns`. Timestamps, `duration`, and billing do not change.                                                                                                                                           |
| `diarize`                      | `auto`       | `auto` or `true`: return `speaker_turns` when timestamps are requested. `false`: omit `speaker_turns` and the speaker markers in `text`; the rest of the transcript does not change.                                                                                                          |
| `num_speakers`                 | unset        | Expected number of speakers, an integer ≥ 1. A best-effort hint that may have no effect on short recordings. Cannot be combined with `min_speakers` or `max_speakers`.                                                                                                                        |
| `min_speakers`, `max_speakers` | unset        | Bounds on the number of speakers, integers ≥ 1, with `min_speakers` ≤ `max_speakers`. Same best-effort rule.                                                                                                                                                                                  |
| `text_format`                  | `written`    | `transcribe-2-pro` only. `written`: numbers, dates, times, and amounts in digits and symbols (`3:30`, `20%`). `spoken`: in words, as said (`twenty-five dollars`).                                                                                                                            |
| `verbatim`                     | `true`       | `transcribe-2-pro` only. `true` keeps filler words, stutters, repetitions, and false starts. `false` leaves out filler sounds, stutters, accidental repetitions, and short false starts; it only removes words, never rewords, and keeps meaningful words and short replies such as `Mm-hmm`. |
| `keyterms`                     | unset        | `transcribe-2-pro` only. Up to 128 words or short phrases for the transcript to spell as listed. Multipart: repeat the field once per term. MessagePack: an array of strings. Rules under "If you use `transcribe-2-pro`".                                                                     |

Multipart values: `tag_audio_events` and `verbatim` are `true` or `false`, `diarize` is `auto`, `true`, or `false`, and `text_format` is `written` or `spoken` (all case-insensitive); speaker counts are digits. MessagePack values: `tag_audio_events` and `verbatim` are booleans, `diarize` is a boolean or `"auto"`/`"true"`/`"false"`, `text_format` is `"written"` or `"spoken"`, speaker counts are integers, and `keyterms` is an array of strings. An invalid value, any of these fields except `keyterms` sent twice in a multipart form, or a speaker count with `diarize=false` returns 400 `invalid_parameter`. `transcribe-1-pro` ignores `text_format`, `verbatim`, and `keyterms`.

Limits and formats:

- `transcribe-1-pro` accepts recordings up to 60 minutes; longer audio returns 400 `audio_too_long`. Send long recordings as compressed audio (MP3, Opus, or AAC); an hour of 128 kbps MP3 is about 55 MiB. A request that is too large returns 413. Send a whole conversation as one file: speaker labels are consistent within one response, not across requests.
- Processing time grows with the length of the recording, and long `transcribe-1-pro` requests can take several minutes. Set a generous client timeout (the examples use 15 minutes); many HTTP libraries default to much less (httpx: 5 s). If a long request fails with a 5xx error or the connection drops, retry it.
- `transcribe-1-pro` accepts WAV, MP3, AAC (including M4A/MP4), FLAC, Ogg (Opus or Vorbis), WebM/Matroska, and MOV, including browser recordings, and uses the first audio track of a video file; send the original file bytes. AIFF, CAF, WMA, AMR, AC-3, and raw (headerless) PCM return 400.

Response (200), an illustrative `transcribe-1-pro` response with `ignore_timestamps=false`:

```json
{
  "text": "<|speaker:0|> Thanks for joining. <|speaker:1|> [laughter] Happy to be here.",
  "duration": 4.2,
  "segments": [
    { "text": "Thanks", "start": 0.16, "end": 0.48 },
    { "text": "for", "start": 0.48, "end": 0.64 },
    { "text": "joining", "start": 0.64, "end": 1.12 },
    { "text": "Happy", "start": 2.24, "end": 2.56 },
    { "text": "to", "start": 2.56, "end": 2.68 },
    { "text": "be", "start": 2.68, "end": 2.8 },
    { "text": "here", "start": 2.8, "end": 3.2 }
  ],
  "language": "English",
  "language_code": "en",
  "request_id": "3f6c2a1e-8b4d-4c7a-9e21-5d0b7f9a6c13",
  "speaker_turns": [
    {
      "speaker": "speaker:0",
      "text": "Thanks for joining.",
      "start": 0.16,
      "end": 1.12
    },
    {
      "speaker": "speaker:1",
      "text": "[laughter] Happy to be here.",
      "start": 2.24,
      "end": 3.2
    }
  ]
}
```

Response fields:

- `text`: The full transcript, with inline `<|speaker:N|>` markers (none with `diarize=false`), usually with a space on each side, and, unless `tag_audio_events=false`, bracketed cues. Text before the first marker belongs to the first turn; unless `diarize=false` was sent, a transcript with no marker is a single speaker (speaker 0).
- `duration`: Audio length in seconds, including silence.
- `segments`: Word-level timestamps `{ text, start, end }` in seconds. Usually one word (one or a few characters in Chinese and Japanese), with no punctuation, markers, or cues; it can be normalized (`35` for `3.5`), so it does not always match `text`. `start` can equal `end`. `[]` (never omitted) when `ignore_timestamps=true`, when no speech was found, or when timing is temporarily unavailable. Segments are not speaker turns.
- `language`: The detected language's English name, such as `English` or `Chinese`. Omitted when it cannot be determined.
- `language_code`: ISO 639-1 code for `language`, such as `en`. Omitted when unknown. If the language cannot be determined and you sent a `language` hint, it reports your hint, unchecked. Responses report one language, even for recordings that switch languages.
- `request_id`: Unique ID for the request, also in error bodies and in the `x-request-id` response header. Include it when you contact support.
- `speaker_turns`: Present only when `ignore_timestamps=false` and `diarize` is not `false`. Turns in the order they occur (`[]` when no speech was found), each `{ speaker: "speaker:N", text, start, end }`. `N` matches the `<|speaker:N|>` marker in `text`; labels identify speakers within one response only. Turn `text` has no markers and keeps cues unless `tag_audio_events=false`. If `segments` is empty, turn times are approximate and can cover the whole recording. Consecutive turns can have the same speaker; do not assume turns are contiguous or non-overlapping. Prefer `speaker_turns` over parsing `text`.

`language` and `language_code` are omitted, never `null`. Do not depend on the order of keys in the JSON.

### curl

```bash
curl --request POST https://api.fish.audio/v1/asr \
  --header "Authorization: Bearer $FISH_API_KEY" \
  --header "model: transcribe-1-pro" \
  --form "audio=@input.wav" \
  --form "ignore_timestamps=false"
```

### Python

```python
import os, httpx

with open("input.wav", "rb") as f:
    r = httpx.post(
        "https://api.fish.audio/v1/asr",
        headers={
            "Authorization": f"Bearer {os.environ['FISH_API_KEY']}",
            "model": "transcribe-1-pro",
        },
        files={"audio": f},
        data={"ignore_timestamps": "false"},
        # Long Pro recordings can take several minutes; httpx defaults to 5 s.
        timeout=httpx.Timeout(900.0, connect=10.0),
    )
if r.is_error:
    try:
        err = r.json()  # {status, message}; transcribe-1-pro adds code, request_id
    except ValueError:
        err = {"status": r.status_code, "message": r.text}  # edge errors may not be JSON
    raise RuntimeError(f"ASR failed: {err}")
result = r.json()
print(result["text"])
for turn in result.get("speaker_turns", []):
    print(f"{turn['speaker']} [{turn['start']:.2f}-{turn['end']:.2f}] {turn['text']}")
```

### Node.js (fetch)

```js
import { readFile } from "node:fs/promises";
// npm install undici@7 (Node.js 20.18.1+; undici 8 needs Node.js 22.19+)
import { Agent, setGlobalDispatcher } from "undici";

// Node's fetch waits only 300 s for response headers; long Pro requests can take longer.
setGlobalDispatcher(
  new Agent({ headersTimeout: 900_000, bodyTimeout: 900_000 })
);

const form = new FormData();
form.append("audio", new Blob([await readFile("input.wav")]), "input.wav");
form.append("ignore_timestamps", "false");

const res = await fetch("https://api.fish.audio/v1/asr", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.FISH_API_KEY}`,
    model: "transcribe-1-pro",
  },
  body: form,
  signal: AbortSignal.timeout(900_000),
});
if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
const result = await res.json();
console.log(result.text);
for (const turn of result.speaker_turns ?? []) {
  console.log(`${turn.speaker} [${turn.start}-${turn.end}] ${turn.text}`);
}
```

MessagePack instead of multipart: send `msgpack.packb({"audio": audio_bytes, "ignore_timestamps": False}, use_bin_type=True)` with `Content-Type: application/msgpack` and the same `model: transcribe-1-pro` header; values are typed (booleans, integers), and `audio` must be raw bytes (`bin`).

### If you use `transcribe-2-pro`

Send `model: transcribe-2-pro`. Everything above applies, including the response, limits, formats, and errors, with these additions:

- `text_format`, `verbatim`, and `keyterms` (see the fields table) apply to the whole recording and do not change the price.
- `verbatim=false`: the model decides what counts as a filler or a false start, so it can occasionally leave one in or remove a short word that was meant.
- `text_format=spoken` is not always followed when `keyterms` is also sent: numbers can come back in digits. For spoken numbers, send no key terms.
- `keyterms` rules, each a 400 `invalid_parameter` whose `message` names the rule and the term's index (`keyterms[3]`, from 0), never the term: at most 128 terms, repeats counted; each term at most 50 characters and 8 space-separated words after trimming and collapsing whitespace, and not empty; no ASCII comma, none of `\ < > [ ] { }`, no control or invisible formatting characters (tabs, line breaks; U+200C and U+200D are accepted); not starting with `style:`, `format:`, `verbatim:`, `tags:`, `language hint:`, or `glossary:` in any case; a repeated term is used once, but two that differ only in case or width are refused; all the terms together must fit in 1024 tokens: long Chinese or Japanese terms reach that well before 128 terms (at about 32 to 37 terms of 32 characters each), and the refusal then says the terms are too long in total for the 1024-token limit, with the token count; send fewer or shorter terms. List only terms likely to be spoken: an unsaid term can occasionally appear in the transcript. Key terms have been tested on short Chinese, Japanese, and English clips.
- In curl, send each term with `--form-string "keyterms=..."` so a term starting with `@` is not read as a file.
- `language`: the hint is passed to the model and guides the transcription; send it when you know the language. It can be an ISO 639-1 or 639-3 code, an English name, or a locale such as `pt-BR`, in any case. An unrecognized hint (for example `auto`) is ignored, never an error. A recognized hint is reported as the response's `language` and `language_code` (`pt` for `pt-BR`) when the transcript agrees with it (no language detected, the hint's language detected, or, for a language detection cannot identify, the transcript mostly in that language's script); otherwise the detected language is reported (Chinese speech sent `ja` returns `Chinese` / `zh`). A wrong hint can still change the transcript, and one in the same script as the speech is not always caught (English sent `az` can return `Azerbaijani`), so send the language actually spoken. For `bs`, `hr`, and `sr`, `language` is `Bosnian/Croatian/Serbian` and `language_code` is the code sent.

### If you use `transcribe-1`

`transcribe-1` is for general transcription of short recordings, and it serves every request whose `model` header is missing or not an exact match. It differs from `transcribe-1-pro` as follows:

- Fields: send only `audio`, `language`, and `ignore_timestamps`. The other fields apply to the Pro models; send them only with `model: transcribe-1-pro` or `model: transcribe-2-pro`.
- Response: `text`, `duration`, `segments`, and, when the language is known, `language` and `language_code`. Speaker markers, `speaker_turns`, and `request_id` are Pro model features.
- Errors: rely only on `status` and `message`.
- Limits: up to 50 MiB per request; keep MP3 and Opus files under 25 MiB. A request over the size limit returns 413 or 400. For recordings longer than a few minutes, use `transcribe-1-pro`. A long request can fail with 503 when it exceeds the processing-time limit; retry, and if it keeps failing, use `transcribe-1-pro` or split the audio.
- Formats: WAV, MP3, AAC (including M4A/MP4), FLAC, and Ogg (Opus or Vorbis). Convert WebM recordings (for example, from a browser's MediaRecorder) to Ogg/Opus, MP3, or WAV first, or use `transcribe-1-pro`.

## Voice Design: `POST /v1/voice-design`

Required headers:

- `Authorization: Bearer <FISH_API_KEY>`
- `Content-Type: application/json`
- `model: voice-design-1` (required; currently the only public Voice Design model)

Response: JSON `{ candidates: VoiceDesignCandidate[] }`. Each candidate includes `audio_base64`; decode it to write the generated audio bytes to a file. The current candidate audio payload is WAV bytes encoded as base64.

### Request body fields (VoiceDesignRequest)

| Field                     | Type           | Default      | Notes                                                                       |
| ------------------------- | -------------- | ------------ | --------------------------------------------------------------------------- |
| `instruction`             | string         | — (required) | Voice design prompt. 1 to 2000 characters.                                  |
| `reference_text`          | string \| null | null         | Optional preview text to read in the generated voice. Up to 150 characters. |
| `language`                | string \| null | null         | Optional language hint such as `en`, `zh`, or `ja`.                         |
| `n`                       | int            | 2            | Number of candidates. Range: 1 to 4.                                        |
| `speed`                   | number         | 1.0          | Speaking speed multiplier. Must be greater than 0 and at most 3.             |
| `num_step`                | int            | 32           | Diffusion steps. Range: 1 to 128.                                           |
| `guidance_scale`          | number         | 2.0          | Prompt guidance. Must be at least 0.                                        |
| `instruct_guidance_scale` | number         | 0.0          | Instruction guidance. Must be at least 0.                                   |
| `seed`                    | int \| null    | null         | Optional deterministic seed for candidate generation.                       |

Do **not** send MessagePack, multipart form data, inline reference audio, or service-internal fields such as `features`, `features_json_file`, or `include_audio_base64`.

### curl

```bash
curl --request POST https://api.fish.audio/v1/voice-design \
  --header "Authorization: Bearer $FISH_API_KEY" \
  --header "Content-Type: application/json" \
  --header "model: voice-design-1" \
  --data '{
    "instruction": "Warm, confident studio narrator with a natural tone",
    "reference_text": "Welcome to Fish Audio.",
    "language": "en",
    "n": 2
  }' | jq -r '.candidates[0].audio_base64' | base64 --decode > voice.wav
```

### Python

```python
import base64
import os
import httpx

r = httpx.post(
    "https://api.fish.audio/v1/voice-design",
    headers={
        "Authorization": f"Bearer {os.environ['FISH_API_KEY']}",
        "Content-Type": "application/json",
        "model": "voice-design-1",
    },
    json={
        "instruction": "Warm, confident studio narrator with a natural tone",
        "reference_text": "Welcome to Fish Audio.",
        "language": "en",
        "n": 2,
    },
    timeout=120,
)
r.raise_for_status()
candidate = r.json()["candidates"][0]
with open("voice.wav", "wb") as f:
    f.write(base64.b64decode(candidate["audio_base64"]))
```

Billing: one successful generation request is charged once, even when it returns multiple candidates. Authentication, validation, balance, concurrency, and service errors are not billed.

## Voice models: `/model`

### List: `GET /model`

Query params: `page_size` (default 10), `page_number` (default 1), `title`, `tag` (string or array), `self` (bool; only your models), `author_id`, `language`, `title_language`, `sort_by` (`score` | `task_count` | `created_at`, default `score`).

Returns `{total, items: ModelEntity[]}`.

### Create: `POST /model` (multipart/form-data)

Required: `type=tts`, `title`, `train_mode=fast`, `voices` (one or more audio file uploads).

Optional: `visibility` (`public` | `unlist` | `private`, default `public`; `cover_image` is required if `public`), `description`, `cover_image`, `texts` (transcripts matching each voice; if omitted, ASR is run on the audio), `tags` (string or array), `enhance_audio_quality` (bool, default `false`).

```bash
curl --request POST https://api.fish.audio/model \
  --header "Authorization: Bearer $FISH_API_KEY" \
  --form "type=tts" \
  --form "train_mode=fast" \
  --form "title=My Voice" \
  --form "visibility=private" \
  --form "voices=@sample1.wav" \
  --form "voices=@sample2.wav" \
  --form "texts=Transcript of sample 1." \
  --form "texts=Transcript of sample 2." \
  --form "tags=en" \
  --form "tags=narration"
```

Returns 201 with the full `ModelEntity` including `_id`, `state` (`created` | `training` | `trained` | `failed`), `visibility`, `samples`, `author`, counts, timestamps. Use `_id` as `reference_id` in `/v1/tts`.

### Get / Update / Delete

- `GET /model/{id}` → `ModelEntity`
- `PATCH /model/{id}`: JSON, form-urlencoded, multipart, or msgpack. Nullable fields: `title`, `description`, `cover_image` (binary), `visibility`, `tags`.
- `DELETE /model/{id}` → 200 on success.

```bash
curl --request PATCH https://api.fish.audio/model/<id> \
  --header "Authorization: Bearer $FISH_API_KEY" \
  --header "Content-Type: application/json" \
  --data '{"title": "Renamed", "visibility": "unlist"}'
```

## Wallet

- `GET /wallet/self/package` → `{user_id, type, total, balance, created_at, updated_at, finished_at}`
- `GET /wallet/self/api-credit` → `{_id, user_id, credit, created_at, updated_at, has_phone_sha256, has_free_credit}`. Pass `?check_free_credit=true` to also populate `has_free_credit` (default `false`; the field is `null` when not checked).

Replace `self` with a specific `user_id` if you have permission; otherwise always use `self`.

## WebSocket TTS: `wss://api.fish.audio/v1/tts/live`

For low-latency / streaming TTS (e.g. LLM token stream → speech). All frames are **MessagePack-encoded** binary messages.

### Connection headers

- `Authorization: Bearer <FISH_API_KEY>`
- `model`: send `s3-pro` (recommended). `s3-pro-free` is the free tier. Other values: `drama-3`, `s2.1-pro`, `s2-pro`, `s1` (deprecated, retires December 31, 2026, then served by `s3-pro`). A request without the header, or with an unrecognized value, is served as `s2.1-pro`.

### Event sequence

Client → server:

1. `StartEvent` (once, first message): `{event: "start", request: <TTSRequest>}`. The `request` object is the same schema as `POST /v1/tts` above. Usually `request.text = ""` and the real text streams in `TextEvent`s. `request.language`, if set, applies to the whole session.
2. `TextEvent` (one per text chunk): `{event: "text", text: "..."}`. Send as many as needed.
3. `FlushEvent` (optional): `{event: "flush"}`. Forces the server to synthesize buffered text immediately (use for turn-taking / low-latency flushes).
4. `CloseEvent` (final): `{event: "stop"}`. **Note the literal is `stop`, not `close`.**

Server → client:

- `AudioEvent`: `{event: "audio", audio: <bytes>}`. Many of these; concatenate in order to reconstruct the audio stream in the format set by `request.format`.
- `FinishEvent`: `{event: "finish", reason: "stop" | "error"}`. A session ends with one of: `finish` with `reason: "stop"` (success), `finish` with `reason: "error"`, an `ErrorEvent`, or the server closing the socket; the last three are failures. After `reason: "stop"`, the socket stays open: send another `StartEvent` for a new session, or close it with code 1000 when you're done. An open socket between sessions does not count against your concurrency limit. Ignore unknown events for forward compatibility.
- `ErrorEvent`: `{event: "error", error: "<message>"}`, plus `max_concurrency` when the account is over its concurrency limit. Sent instead of `FinishEvent` when the server cannot start or continue synthesis, for example `Reference not found` for an unknown `reference_id`, or the same out-of-range messages as the HTTP 400s (`Invalid chunk_length 50. chunk_length must be in [100, 300].`). No `FinishEvent` follows it, so a client that waits only for `finish` waits forever. After an error in what you sent (such as these two), the session ends and the socket stays open: send another `StartEvent` or close it. After a concurrency refusal the socket closes, and a server-side failure can close it too.
- The server can also close the socket without any event, for example when `request.format` is unsupported. Treat a close before `finish` as a failed session.

These events arrive only on an established connection. A connection the server refuses at the handshake, for example with an invalid API key (HTTP 401), gets an HTTP error response instead of a WebSocket, so no event arrives: `websockets` raises `InvalidStatus` from `connect()`, and `ws` emits `error` with `Unexpected server response: 401`.

### Python example (`websockets>=14` + `msgpack`)

`additional_headers` is the parameter name in `websockets` v14+. On older
releases use `extra_headers=` or import from `websockets.legacy.client`.

This example sends all of its text before it reads. For text that arrives while
audio is playing, such as an LLM stream, use the SDK:
`https://docs.fish.audio/features/text-to-speech/realtime`. The released Python
SDK (`fish-audio-sdk` 1.8.1) does not yet raise on a standalone `error` event: it
keeps waiting. This is fixed in the SDK repository and ships with the next release.

```python
import asyncio, os, msgpack, websockets

URL = "wss://api.fish.audio/v1/tts/live"
HEADERS = {"Authorization": f"Bearer {os.environ['FISH_API_KEY']}", "model": "s3-pro"}

async def main():
    async with websockets.connect(URL, additional_headers=HEADERS, max_size=None) as ws:
        # add "reference_id": "<voice id>" to request for a specific voice
        await ws.send(msgpack.packb({"event": "start", "request": {"text": "", "format": "mp3"}}))
        for chunk in ["Hello ", "from ", "Fish Audio."]:
            await ws.send(msgpack.packb({"event": "text", "text": chunk}))
        await ws.send(msgpack.packb({"event": "stop"}))

        audio = []
        async for raw in ws:  # unknown events are ignored
            msg = msgpack.unpackb(raw)
            if msg["event"] == "audio":
                audio.append(msg["audio"])
            elif msg["event"] == "finish" and msg["reason"] == "stop":
                with open("out.mp3", "wb") as f:
                    f.write(b"".join(audio))
                return  # leaving the block closes the socket with code 1000
            elif msg["event"] == "error":
                raise RuntimeError(f"TTS failed: {msg.get('error') or 'error event'}")
            elif msg["event"] == "finish":
                raise RuntimeError(f"TTS failed: {msg.get('message') or 'finish with reason ' + str(msg.get('reason'))}")
        raise RuntimeError(f"TTS failed: the connection closed before finish ({ws.close_code} {ws.close_reason})")

asyncio.run(main())
```

### Node.js example (`ws` + `@msgpack/msgpack`)

Like the Python example, it sends all of its text before it reads; for an LLM
stream, use the SDK: `https://docs.fish.audio/features/text-to-speech/realtime`.

```js
import WebSocket from "ws";
import { encode, decode } from "@msgpack/msgpack";
import { writeFileSync } from "node:fs";

const ws = new WebSocket("wss://api.fish.audio/v1/tts/live", {
  headers: { Authorization: `Bearer ${process.env.FISH_API_KEY}`, model: "s3-pro" },
});
const audio = [];
let finished = false;

function fail(reason) {
  ws.close(1000);
  throw new Error(`TTS failed: ${reason}`);
}

ws.on("open", () => {
  // add reference_id: "<voice id>" to request for a specific voice
  ws.send(encode({ event: "start", request: { text: "", format: "mp3" } }));
  for (const text of ["Hello ", "from ", "Fish Audio."]) ws.send(encode({ event: "text", text }));
  ws.send(encode({ event: "stop" }));
});

ws.on("message", (buf) => {
  const msg = decode(buf); // unknown events are ignored
  if (msg.event === "audio") audio.push(msg.audio);
  else if (msg.event === "finish" && msg.reason === "stop") {
    finished = true;
    writeFileSync("out.mp3", Buffer.concat(audio));
    ws.close(1000);
  } else if (msg.event === "error") {
    fail(msg.error || "error event");
  } else if (msg.event === "finish") {
    fail(msg.message || `finish with reason ${msg.reason}`);
  }
});

// "error" also fires when the handshake is refused, for example "Unexpected server response: 401".
ws.on("error", (err) => fail(err.message));
ws.on("close", (code, reason) => {
  if (!finished) fail(`the connection closed before finish (${code} ${reason})`);
});
```

## Emotion / expression control

S2-Pro and the S2.1-Pro models use free-form `[bracket]` natural-language tags inside `text`, e.g. `[slightly sarcastic, rising tone]`; there is no separate parameter. The deprecated S1 model uses legacy `(parenthesis)` tags, e.g. `(happy) What a day!`. The API does not convert between the two, so write new code with `[bracket]` tags (S1 retires December 31, 2026). Full list: `https://docs.fish.audio/api-reference/emotion-reference.md`.

## Encoding and content-type rules

- Use `application/json` for normal TTS requests. It's the simplest and works for `reference_id` flows.
- Use `application/msgpack` when you need to send raw audio bytes inline (inline `references`, or the WebSocket protocol).
- Use `multipart/form-data` for `/v1/asr` and `POST /model` because they upload files. `/v1/asr` also accepts `application/msgpack`; it does not accept base64 audio in JSON.
- All WebSocket frames are MessagePack binary, regardless of inner payload.

## Error handling checklist

- 400 on `POST /v1/tts` → `language` is longer than 35 characters or contains characters other than letters, digits, `-` and `_`.
- 401 → missing / bad `Authorization` header.
- 402 → out of credit. Check `/wallet/self/api-credit`.
- 404 → bad `model/{id}` (voice model doesn't exist or isn't visible to you).
- 400 on `POST /v1/tts` → also invalid parameters; `message` names the problem. Seen: an unknown `format` or `latency`, a value out of range (`top_p`, `chunk_length`, `prosody.speed`, `mp3_bitrate`), `references` that are not valid audio (send them as msgpack), a `reference_id` that doesn't exist (`Reference not found`).
- 422 → field validation on other endpoints, for example `GET /model?page_size=0` or `POST /model` without `title`; the response's `errors` array, when present (some `422`s carry only `status` and `message`), lists up to 20 invalid fields, each with `field`, `in` (where it was sent, such as `query`, `body` or `header`), `code` and `message`; `message` summarizes the first one and counts the rest.
- WebSocket `/v1/tts/live`, on an established connection: a failure arrives as an `error` event (`{event: "error", error: "<message>"}`), and no `finish` follows it. Surface `error` and stop sending; the socket may stay open for another `StartEvent`. Treat a `finish` with `reason: "error"`, or a close before `finish`, as a failure too. Before the connection opens, a refused handshake comes back as an HTTP status instead (for example 401 for an invalid key), with no WebSocket event.
- `POST /v1/asr` (`transcribe-1-pro`, `transcribe-2-pro`): branch on the HTTP status and on `code`, never on `message`. New `code` values may be added; handle unknown codes by HTTP status. With `transcribe-1`, rely only on `status` and `message`.
  - 400 → fix the request; do not retry. Codes: `invalid_request` (unreadable body, missing or repeated `audio`), `invalid_parameter` (bad or conflicting field values), `invalid_audio` (undecodable or unsupported format), `audio_too_long` (over 60 minutes), `audio_too_short` (under about 0.08 s).
  - 413 → request too large (`request_too_large`). It may come from the network edge without a JSON body. Send compressed audio.
  - 415 → unsupported `Content-Type` (`unsupported_media_type`). Use `multipart/form-data` or `application/msgpack`.
  - 429 → usually your account is at its concurrency limit, shared by all its API keys; each `/v1/asr` request holds a slot until its response returns. No `Retry-After` header is sent; retry with exponential backoff.
  - 500 (`internal_error`), 502, 503 (`upstream_unavailable`, `upstream_timeout`, `excessive_repetition`, `diarization_failed`), 504 → temporary; retry with exponential backoff.
  - Any other 4xx (`upstream_rejected`, rare) → do not retry.

## Decision shortcuts

- User just wants audio from text → `POST /v1/tts` with JSON + `reference_id`.
- User has a raw voice clip and wants instant cloning → `POST /v1/tts` with MessagePack + `references`.
- User wants dialogue between multiple speakers → `POST /v1/tts` on `s3-pro` with `reference_id` array and `<|speaker:N|>` tags.
- User is streaming tokens from an LLM and wants speech to play as it arrives → WebSocket `/v1/tts/live`.
- User wants a persistent custom voice they can reuse → `POST /model` first, then reuse the returned `_id` as `reference_id`.
- User wants a transcript → `POST /v1/asr` with the `model: transcribe-1-pro` header (send it on every request; without it, the request runs on `transcribe-1`).

<!-- /vendor-file -->

<!-- vendor-file: skills/fish-audio-sdk/SKILL.md -->
---
name: fish-audio-sdk
description: Write code with the official Fish Audio SDKs, Python (`fishaudio`, PyPI `fish-audio-sdk`) and JavaScript/TypeScript (`fish-audio`). Use when the user wants text-to-speech, speech-to-text (including realtime transcription in JavaScript), voice cloning / voice-model management, or realtime WebSocket TTS through the installed SDK rather than raw HTTP. Covers install and auth, sync + async Python, the TypeScript client, exact method signatures and defaults, model selection (including the S2.1 typing caveat), the real exception types, and the Python↔JavaScript naming differences. For raw REST/WebSocket calls without an SDK (curl, unsupported languages, edge runtimes), use the `fish-audio-api` skill instead.
---

# Fish Audio SDK Skill

Use this skill to generate correct, runnable code with the **official Fish Audio SDKs**:

- **Python**: package `fish-audio-sdk` on PyPI, imported as `fishaudio`. (The same wheel still ships a separate legacy `fish_audio_sdk` package. Do **not** mix them; everything here is the modern `fishaudio` package.)
- **JavaScript / TypeScript**: package `fish-audio` on npm (0.5.0), imported as `FishAudioClient`. Node.js 20+; `import` and `require` both work.

If the user wants raw `curl` / HTTP / WebSocket without installing an SDK, use the **`fish-audio-api`** skill instead.

> This file is the index. Deeper, task-specific rules and full examples live in [`references/`](references/). Read the reference for the task you're doing before writing code.

## Global facts

- **Auth:** both SDKs read the API key from the `FISH_API_KEY` environment variable automatically. Get keys at `https://fish.audio/app/api-keys`. Never hardcode a key.
- **Base URL:** `https://api.fish.audio` (override with `base_url=` in Python / `baseUrl:` in JS).
- **TTS models:** the API supports `s1` (deprecated), `s2-pro`, `s2.1-pro`, `drama-3`, `s3-pro` (recommended), and `s3-pro-free` (the same model at $0 under fair-use limits, for testing and prototyping). Pass `s3-pro` explicitly: it is the default only in the current SDK releases (the `fishaudio` client in `fish-audio-sdk` 1.8.0+, `fish-audio` 0.4.0+; the legacy `fish_audio_sdk.Session` sends `speech-1.5`); older versions default to other models, some to `s1` (table: `https://docs.fish.audio/developer-guide/models-pricing/migrate-from-s1#default-model-by-sdk-version`). Do not choose `s1` for new code: S1 is deprecated and will be retired on December 31, 2026. After that date, requests that specify `s1` are served by `s3-pro` (migration: `https://docs.fish.audio/developer-guide/models-pricing/migrate-from-s1`). The Python SDK's `Model` type is the literals `s1`, `s2-pro`, `s2.1-pro`, `s2.1-pro-free`, `drama-3`, `s3-pro` and `s3-pro-free`; the TTS methods take `model: Model | str`, so passing any other string needs no `# type: ignore` (a variable annotated `Model` still only takes the listed literals). The JS SDK's `Backends` type names `s1`, `s2-pro`, `s2.1-pro`, `s2.1-pro-free`, `drama-3`, `s3-pro` and `s3-pro-free` and accepts any other string from `fish-audio` 0.4.0, so no cast is needed there; on 0.1.0 and earlier `"s3-pro"` needs `as Backends`. `speech-1.5` / `speech-1.6` are **deprecated**. In Python pass `model="s3-pro"` (keyword); in JS pass `"s3-pro"` as the **positional** `backend` argument.
- **ASR models:** use `transcribe-2-pro` (recommended: speaker turns, long recordings, emotion cues, plus key terms and written or spoken numbers through the API); `transcribe-1-pro` is the previous Pro model. The model is selected by the `model` HTTP header: in JS pass `model: "transcribe-2-pro"` in the `convert()` request (`fish-audio` 0.2.0+), in Python send the header with `RequestOptions(additional_headers=...)`. A request without it is served and billed as `transcribe-1`, the model for short recordings. See [references/speech-to-text.md](references/speech-to-text.md).
- **`transcribe-2-pro`:** another ASR model, selected the same way as `transcribe-1-pro` with the header value `transcribe-2-pro`. It returns the same response format; its `text_format`, `verbatim`, and `keyterms` fields need raw HTTP (see the `fish-audio-api` skill).
- **Audio formats:** `mp3` (default), `wav`, `pcm`, `opus`.
- **Playback in examples:** `play()` shells out to a system audio tool: Python uses **ffmpeg/ffplay** (or `mpv`), JS uses **ffplay**. It is for local/desktop use; in a server, `save()` to a file or stream the bytes instead. See [references/installation.md](references/installation.md).

## Quick start: Python

```python
from fishaudio import FishAudio
from fishaudio.utils import play, save

client = FishAudio()  # reads FISH_API_KEY

# Generate speech (returns the full audio as bytes)
audio = client.tts.convert(text="Hello from Fish Audio!", model="s3-pro")

save(audio, "output.mp3")   # write to a file
# play(audio)               # or play locally (needs ffmpeg)
```

Async: identical resource tree on `AsyncFishAudio`, used as a context manager:

```python
import asyncio
from fishaudio import AsyncFishAudio
from fishaudio.utils import save

async def main():
    async with AsyncFishAudio() as client:
        audio = await client.tts.convert(text="Hello from Fish Audio!", model="s3-pro")
        save(audio, "output.mp3")

asyncio.run(main())
```

## Quick start: JavaScript / TypeScript

```ts
import { FishAudioClient, play } from "fish-audio";

const client = new FishAudioClient({ apiKey: process.env.FISH_API_KEY });

// convert() returns audio you can play or pipe to a file
const audio = await client.textToSpeech.convert(
  { text: "Hello from Fish Audio!" },
  "s3-pro", // the model is the positional backend argument
);
await play(audio); // local playback (needs ffplay)
```

To pick a model in JS, pass `backend` as the **positional** argument (not a named option):

```ts
const audio = await client.textToSpeech.convert(
  { text: "Hi" },
  "s3-pro"
);
```

## Capabilities → references

| Task                                                                      | Reference                                                    |
| ------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Install, auth, playback deps, verify a key                                | [references/installation.md](references/installation.md)     |
| Text-to-Speech (convert, stream, formats, prosody, model select)          | [references/text-to-speech.md](references/text-to-speech.md) |
| Voice cloning (instant references + persistent voice models)              | [references/voice-cloning.md](references/voice-cloning.md)   |
| Speech-to-Text (models, timestamps, response fields by SDK version, realtime in JS) | [references/speech-to-text.md](references/speech-to-text.md) |
| Realtime WebSocket TTS (stream text → audio)                              | [references/websocket.md](references/websocket.md)           |
| Errors, retries, and timeouts (the **real** exception types)              | [references/errors.md](references/errors.md)                 |

## Python ↔ JavaScript name map

The two SDKs do **not** use the same names. Use this map when porting code between them.

| Concept               | Python (`fishaudio`)                              | JavaScript (`fish-audio`)                                  |
| --------------------- | ------------------------------------------------- | ---------------------------------------------------------- |
| Client                | `FishAudio()` / `AsyncFishAudio()`                | `new FishAudioClient({ apiKey })`                          |
| Text-to-Speech        | `client.tts.convert(text=...)` → `bytes`          | `client.textToSpeech.convert({ text })`                    |
| TTS HTTP stream       | `client.tts.stream(...)` → `AudioStream`          | (use `convert`; realtime streaming is `convertRealtime`)   |
| Realtime WebSocket    | `client.tts.stream_websocket(text_stream)`        | `client.textToSpeech.convertRealtime(request, textStream)` |
| TTS + word timestamps | `client.tts.convert_with_timestamps(text=...)`    | not in the SDK; call the HTTP endpoint                     |
| Speech-to-Text        | `client.asr.transcribe(audio=...)`                | `client.speechToText.convert({ audio })`                   |
| Realtime STT          | see the Python SDK reference                      | `client.speechToText.convertRealtime(request, audio)`      |
| List voice models     | `client.voices.list()`                            | `client.voices.search()`                                   |
| Get voice model       | `client.voices.get(id)`                           | `client.voices.get(id)`                                    |
| Create voice (clone)  | `client.voices.create(title=..., voices=[bytes])` | `client.voices.ivc.create({ title, voices: [File] })`      |
| Update / delete voice | `client.voices.update(id, ...)` / `delete(id)`    | `client.voices.update(id, ...)` / `delete(id)`             |
| Credit balance        | `client.account.get_credits()`                    | `client.user.get_api_credit()`                             |
| Subscription package  | `client.account.get_package()`                    | `client.user.get_package()`                                |
| Choose model          | `model="s3-pro"` keyword arg                      | positional `backend` arg, e.g. `convert(req, "s3-pro")`    |
| ASR model (header)    | `RequestOptions(additional_headers=...)`          | `convert({ audio, model: "transcribe-1-pro" })`            |

## Decision shortcuts

- **Audio from text** → `tts.convert` (Python) / `textToSpeech.convert` (JS).
- **Audio plus the time of each word (captions, highlighting)** → `tts.convert_with_timestamps` / `tts.stream_with_timestamps` (Python, `fish-audio-sdk` 1.6.0+). See "Word timestamps" in `references/text-to-speech.md`.
- **Reuse a saved voice** → pass `reference_id` (the voice model `id`).
- **Clone a voice instantly from a clip** → pass `references=[ReferenceAudio(audio=..., text=...)]` (Python) / `references: [{ audio, text }]` (JS). See [voice-cloning](references/voice-cloning.md).
- **Persistent custom voice to reuse** → create a voice model, then use its `id` as `reference_id`.
- **Stream tokens from an LLM and play speech as it arrives** → `tts.stream_websocket` (Python) / `textToSpeech.convertRealtime` (JS). See [websocket](references/websocket.md).
- **Transcribe audio** → `asr.transcribe` (Python) / `speechToText.convert` (JS) with `transcribe-2-pro` selected (recommended; without it, the request runs on `transcribe-1`). Pro request fields, `speaker_turns`, `request_id`, and the language fields need raw HTTP in Python (`fish-audio-sdk` 1.3.0). See [speech-to-text](references/speech-to-text.md).
- **Transcribe live audio turn by turn** → `speechToText.convertRealtime` (JS, Node.js only); see the realtime section of the speech-to-text reference.

## Gotchas (verified against the SDK source)

- Python `latency` accepts `"normal"`, `"balanced"` (default) and, from `fish-audio-sdk` 1.8.1, `"low"`; 1.8.0's `TTSConfig` rejects `"low"`. `"low"` is not available on `s3-pro-free`.
- The Python client has **no `max_retries`** and does **not** auto-retry; the JS client **does** auto-retry (configurable via per-call `requestOptions.maxRetries`). See [errors](references/errors.md).
- Python defines a `ValidationError` class but **never raises it**, so don't catch it expecting validation failures. Invalid `TTSConfig` values raise pydantic's `ValidationError` before any request (not a `FishAudioError`); values the API rejects surface as `APIError` (`400` from text to speech, also for an unknown `reference_id`; `BadRequestError` from 1.10.0). From `fish-audio-sdk` 1.10.0, `except FishAudioError` catches every API and connection failure, including timeouts (`APIConnectionError`); your own text or audio source's exception, `TypeError` for a wrong text source and WebSocket decoder errors are not wrapped, and every error has `.trace_id` and `.error_code` for support. The JS SDK throws `UnprocessableEntityError` on 422.
- ASR segment `start` / `end` and `duration` are all in **seconds**. In `fish-audio-sdk` 1.3.0 and earlier, the `ASRResponse` docstring says milliseconds; that is wrong. See [speech-to-text](references/speech-to-text.md).

<!-- /vendor-file -->

<!-- vendor-file: skills/fish-audio-sdk/references/errors.md -->
# Errors, Retries & Timeouts

The two SDKs have **different** exception models. The tables below reflect what the SDK source actually raises; not every exported class is thrown.

## Python exceptions

From `fish-audio-sdk` 1.10.0, every API or connection failure raises a `FishAudioError`, including refused WebSocket handshakes, connection failures and timeouts. Not wrapped: your own text/audio source's exception, `TypeError` for a wrong text source, and WebSocket decoder errors (`httpx_ws.WebSocketInvalidTypeReceived` for a text frame on TTS); an unreadable `tts.stream_with_timestamps()` event raises `FishAudioError`. Every one has `.trace_id` and `.error_code` (either can be `None`): quote both to support.

| Exception                  | When                                                    | Attributes / notes                                     |
| -------------------------- | ------------------------------------------------------- | ------------------------------------------------------ |
| `APIError`                 | base for error responses and refused handshakes         | `.status`, `.message`, `.body`, `.headers`             |
| `BadRequestError`          | 400 (bad parameter, unknown `reference_id`); 1.10.0+    | (APIError)                                             |
| `AuthenticationError`      | 401 (bad/missing key)                                   | (APIError)                                             |
| `PaymentRequiredError`     | 402 (no API credit); 1.10.0+                            | (APIError)                                             |
| `PermissionError`          | 403                                                     | (APIError)                                             |
| `NotFoundError`            | 404 (e.g. `voices.get()` with an unknown id)            | (APIError)                                             |
| `UnprocessableEntityError` | 422 (e.g. `voices.list(page_size=0)`); 1.10.0+          | (APIError)                                             |
| `RateLimitError`           | 429                                                     | (APIError)                                             |
| `ServerError`              | 5xx                                                     | (APIError)                                             |
| `APIConnectionError`       | no response: refused, DNS, broken; 1.10.0+              | also the httpx class raised before                     |
| `APITimeoutError`          | HTTP request or handshake timed out; 1.10.0+            | subclass of `APIConnectionError`                       |
| `WebSocketError`           | the server ended or closed a realtime TTS stream early  | —                                                      |
| `WebSocketConnectionError` | a realtime stream lost its connection; 1.10.0+          | subclass of `WebSocketError` and `APIConnectionError`  |
| `ASRRealtimeError`         | a realtime STT session ended with an error              | `.error_type`, `.code`, `.request_id`, `.close_code`   |
| `DependencyError`          | missing system tool (e.g. ffmpeg for `play()`)          | `.dependency`, `.install_command`                      |

Before 1.10.0: 400/402/422 were plain `APIError`; connection failures and timeouts raised httpx errors (`httpx.ConnectError`, `httpx.ReadTimeout`, ...); a refused `tts.stream_websocket` handshake raised `httpx_ws.WebSocketUpgradeError`. Those catches still work on 1.10.0 but are deprecated. A recoverable realtime STT error is not raised: it is an `error` event and the session continues.

```python
from fishaudio import FishAudio
from fishaudio.exceptions import (
    APIConnectionError,
    APIError,
    AuthenticationError,
    FishAudioError,
    RateLimitError,
)

client = FishAudio()
try:
    audio = client.tts.convert(text="Hello!", reference_id="maybe-missing")
except AuthenticationError:
    ...  # bad API key
except RateLimitError:
    ...  # slow down / out of quota
except APIError as e:
    print(e.status, e.message)  # any other error response; 400 for an unknown reference_id
except APIConnectionError as e:
    print("no response:", e)    # connection failed, broke or timed out (1.10.0+)
except FishAudioError as e:
    print("SDK error:", e, e.trace_id, e.error_code)  # e.g. WebSocketError, DependencyError
```

> **Do not catch `fishaudio.exceptions.ValidationError`.** The class exists and is exported, but the SDK **never raises it**. Invalid `TTSConfig` values raise pydantic's `ValidationError` before any request is sent (not a `FishAudioError`). Values the API rejects come back as an `APIError`: `400` from text to speech (an unknown `format`, an out-of-range value, an unknown `reference_id`), `422` for an invalid query parameter such as `voices.list(page_size=0)`.

### Retries & timeouts (Python)

- **No automatic retries.** The Python client makes a single request and raises on failure. Implement your own retry loop if you need one (e.g. back off on `RateLimitError`, `ServerError` and, from 1.10.0, `APIConnectionError`).
- **Timeout** is set on the client: `FishAudio(timeout=240.0)` (seconds, default 240).
- `RequestOptions(max_retries=...)` exists but is currently a **no-op**, so don't rely on it. `RequestOptions(timeout=..., additional_headers=...)` does work per request:

```python
from fishaudio.core.request_options import RequestOptions

audio = client.tts.convert(
    text="Hello!",
    request_options=RequestOptions(timeout=30.0, additional_headers={"X-Trace": "abc"}),
)
```

## JavaScript exceptions

```ts
import {
  FishAudioClient,
  FishAudioError,
} from "fish-audio";
import { UnprocessableEntityError } from "fish-audio"; // re-exported from the package root

const client = new FishAudioClient();
try {
  const audio = await client.textToSpeech.convert({
    text: "Hello!",
    reference_id: "maybe-missing",
  });
} catch (err) {
  if (err instanceof UnprocessableEntityError) {
    type Body = { message?: string; errors?: { field: string; in: string; code: string; message: string }[] };
    const body = typeof err.body === "object" && err.body !== null ? (err.body as Body) : undefined;
    // errors, when present: e.g. [{ field: "page_size", in: "query", code: "out_of_range", ... }]
    console.error("422 validation:", body?.errors || body?.message || err.body || err.message);
  } else if (err instanceof FishAudioError) {
    if (err.statusCode === undefined) {
      console.error("no status:", err.message); // a timeout or a network error
    } else {
      console.error(err.statusCode, err.body); // branch on err.statusCode (401/403/404/...)
    }
  } else {
    throw err;
  }
}
```

What the JS client actually throws for ordinary HTTP requests (`convert`, `voices.*`, `user.*`, ...):

| Error                                                 | When                                                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `UnprocessableEntityError` (extends `FishAudioError`) | 422, the **only** typed HTTP subclass thrown; for a JSON response `.body` is `{ status, message, errors?: [{ field, in, code, message }] }`, and `errors` is not always present; a response that is not JSON leaves `.body` a string. Read it with the guarded fallback in the example above |
| `FishAudioError`                                      | every other non-2xx response; read `.statusCode`, `.body`, `.rawResponse`                   |
| `FishAudioError` with no `statusCode`                 | no usable response: the request exceeded the timeout or the network failed. with Node.js's built-in `fetch`, 0.2.0 does not throw the exported `FishAudioTimeoutError`; a `fetch` that rejects with `AbortError` does |

> For HTTP requests, the package also exports `BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, and `TooEarlyError`, but the client throws a generic `FishAudioError` for those statuses. **Branch on `err.statusCode`** rather than relying on `instanceof NotFoundError`.

Realtime speech-to-text (`speechToText.convertRealtime`) throws from the `for await` loop:

| Error                                                                        | When                                                                                                                           |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `BadRequestError` / `UnauthorizedError` / `ForbiddenError` / `NotFoundError` | the WebSocket handshake was refused with 400 / 401 / 403 / 404 (an invalid API key gives `UnauthorizedError`)                  |
| `FishAudioError`                                                             | the handshake was refused with any other status, such as 402 or 429; read `.statusCode` and `.body`                            |
| `RealtimeSTTError` (extends `FishAudioError`)                                | the session failed or the connection was lost; read `.errorType`, `.closeCode`, `.requestId`, and `.statusCode` when it is set |

All of these extend `FishAudioError`. `err.statusCode` is set when the handshake is refused. On a `RealtimeSTTError` it can be `undefined`: a lost connection has a `closeCode` but no HTTP status, so handle connection errors without relying on a status.

### Retries & timeouts (JavaScript)

- **Automatic retries are built in.** The client retries `408`, `429`, and `>= 500` with exponential backoff (≈1 s base, 60 s cap) plus jitter, honoring `Retry-After`. You don't need to hand-roll a 429 loop.
- Tune per call via `requestOptions` (the trailing argument on every HTTP method; in 0.5.0, `speechToText.convertRealtime` takes `abortSignal`, `timeoutInSeconds` and `headers`, and `textToSpeech.convertRealtime` takes `headers`, sent on the WebSocket handshake; see `https://docs.fish.audio/api-reference/sdk/javascript/api-reference#request-options`):

```ts
const audio = await client.textToSpeech.convert({ text: "Hello!" }, "s3-pro", {
  maxRetries: 5,
  timeoutInSeconds: 30,
  abortSignal: controller.signal,
});
```

- Default request timeout is **240 s** (`240000 ms`); override with `requestOptions.timeoutInSeconds`.
- `requestOptions` also accepts per-request `apiKey`, `headers`, and `queryParams`.

## Inspecting raw responses (JS)

Every HTTP method returns an awaitable that also exposes the raw response (the realtime WebSocket methods do not):

```ts
const { data, rawResponse } = await client.textToSpeech
  .convert({ text: "Hi" })
  .withRawResponse();
console.log(rawResponse.headers);
```

<!-- /vendor-file -->

<!-- vendor-file: skills/fish-audio-sdk/references/installation.md -->
# Installation & Authentication

## Python (`fishaudio`)

```bash
pip install fish-audio-sdk          # imported as `fishaudio`
pip install "fish-audio-sdk[utils]" # adds local audio playback helpers (play)
```

- Requires Python 3.9+.
- Import name is **`fishaudio`** even though the PyPI/dist name is `fish-audio-sdk`.

## JavaScript / TypeScript (`fish-audio`)

```bash
npm install fish-audio
# or: pnpm add fish-audio  / yarn add fish-audio
```

- Requires Node.js 20+ (uses the global `fetch`, `File` and Web Streams).
- Ships ES module and CommonJS builds: `import { FishAudioClient } from "fish-audio"` and `const { FishAudioClient } = require("fish-audio")` both work (`require` needs `fish-audio` 0.2.0+).
- The WebSocket methods (`textToSpeech.convertRealtime`, `speechToText.convertRealtime`) are Node.js only.

## Authentication

Get an API key at `https://fish.audio/app/api-keys`. Both SDKs read `FISH_API_KEY` from the environment automatically.

```bash
export FISH_API_KEY=your_api_key_here
```

```python
from fishaudio import FishAudio

client = FishAudio()                       # reads FISH_API_KEY
client = FishAudio(api_key="your_api_key") # or pass explicitly
```

```ts
import { FishAudioClient } from "fish-audio";

const client = new FishAudioClient(); // reads FISH_API_KEY
const client2 = new FishAudioClient({ apiKey: process.env.MY_KEY }); // or pass explicitly
```

Never hardcode a key in source. If neither the argument nor `FISH_API_KEY` is set, the Python client raises `ValueError` at construction time.

### Other client options

| Option             | Python                              | JavaScript                                 |
| ------------------ | ----------------------------------- | ------------------------------------------ |
| API key            | `api_key=`                          | `apiKey:`                                  |
| Base URL           | `base_url="https://api.fish.audio"` | `baseUrl:` / `environment:`                |
| Request timeout    | `timeout=240.0` (seconds)           | per-call `requestOptions.timeoutInSeconds` |
| Custom HTTP client | `httpx_client=`                     | (not exposed)                              |

> Python caveat: if you pass your own `httpx_client`, your `base_url` and `timeout` are **not** applied to it. Pre-configure those on the client you inject. The SDK still adds the `Authorization` header to every request.

There is no client-level `max_retries` or `default_headers` option in Python. Per-request headers go through `request_options`. See [errors.md](errors.md) for retry/timeout behavior.

## Local audio playback

The `play()` helper is for local/desktop use and shells out to a system tool:

- **Python:** needs `ffmpeg` (or pass `use_ffmpeg=False` to try `mpv`). Install the `[utils]` extra. Missing tools raise `DependencyError` with the install command.
- **JavaScript:** spawns `ffplay` (from ffmpeg) and is **Node-only**.

Install ffmpeg:

```bash
# macOS
brew install ffmpeg
# Debian/Ubuntu
sudo apt-get install ffmpeg
```

In a server or browser context, don't use `play()`. Use `save()` (Python) or write/stream the bytes yourself.

## Verify a key works

```python
from fishaudio import FishAudio

client = FishAudio()
print(client.account.get_credits())  # raises AuthenticationError (401) if the key is bad
```

```ts
import { FishAudioClient } from "fish-audio";

const client = new FishAudioClient();
console.log(await client.user.get_api_credit());
```

<!-- /vendor-file -->

<!-- vendor-file: skills/fish-audio-sdk/references/speech-to-text.md -->
# Speech-to-Text (ASR)

Both SDKs wrap `POST /v1/asr`: one audio file per request, and the response arrives when the whole file has been transcribed. Use `transcribe-2-pro`, the recommended model, selected by the `model` HTTP header on every request. The JS SDK (`fish-audio` 0.2.0+) also streams live audio to `transcribe-stream-1`; see [JavaScript realtime](#javascript-realtime-speechtotextconvertrealtime). Full guide: `https://docs.fish.audio/features/speech-to-text`.

## Choose a model

- `transcribe-1-pro`: the previous Pro model. Recordings up to 60 minutes, including multi-speaker conversations. `text` contains inline `<|speaker:N|>` markers and bracketed emotion or vocal-event cues such as `[laughter]` or `[高兴]`, and the API returns structured `speaker_turns` when you request timestamps.
- `transcribe-2-pro` (recommended): the same kinds of recordings and the same response format as `transcribe-1-pro`, plus the request fields `text_format` (written or spoken numbers), `verbatim`, and `keyterms`, and the `language` hint is passed to the model. Neither SDK can send those three fields; call the API directly (see the `fish-audio-api` skill).
- `transcribe-1`: general transcription of short recordings. It serves every request whose `model` header is missing or not an exact match.

Select `transcribe-1-pro` with the `model` header (select `transcribe-2-pro` the same way):

- Python: `request_options=RequestOptions(additional_headers={"model": "transcribe-1-pro"})`, with `from fishaudio.core import RequestOptions`.
- JavaScript: pass `model: "transcribe-1-pro"` in the `convert` request (`fish-audio` 0.2.0+; on 0.1.0, pass `{ headers: { model: "transcribe-1-pro" } }` as the second argument).
- Write the value exactly, in lowercase. A missing or unrecognized value (for example `Transcribe-1-Pro`, `transcribe-1pro`, or `transcribe-2`) is served and billed as `transcribe-1`, and no error is returned. If you expected a Pro model but the transcript has no speaker markers and you did not send `diarize=false`, check the header.

## Python: `client.asr.transcribe`

```python
from fishaudio import FishAudio
from fishaudio.core import RequestOptions

client = FishAudio()  # reads FISH_API_KEY

with open("audio.wav", "rb") as f:
    result = client.asr.transcribe(
        audio=f.read(),
        language="en",  # optional hint; omit to auto-detect
        request_options=RequestOptions(
            additional_headers={"model": "transcribe-1-pro"},  # without this header: transcribe-1
            timeout=900,  # long Pro recordings can take several minutes
        ),
    )

print(result.text)

for seg in result.segments:
    print(f"[{seg.start:.2f}s - {seg.end:.2f}s] {seg.text}")
```

Keyword params:

| Param                | Type                     | Default      | Notes                                                                                                                                          |
| -------------------- | ------------------------ | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `audio`              | `bytes`                  | — (required) | Raw file bytes; the format is detected from the content. The SDK sends them as MessagePack.                                                    |
| `language`           | `str`                    | auto-detect  | Optional hint, a lowercase ISO 639-1 code (`"en"`, `"zh"`, `"ja"`). Detection still runs, and the hint does not force the transcript language. |
| `include_timestamps` | `bool`                   | `True`       | `True` (default) requests word-level timestamps, which adds processing time; pass `False` when you only need text (`segments` is then empty).  |
| `request_options`    | `RequestOptions \| None` | `None`       | Per-request `timeout` and headers. Select the model here: `RequestOptions(additional_headers={"model": "transcribe-1-pro"})`.                  |

### Response shape (`ASRResponse`)

```python
result.text            # str: full transcript (Pro: with <|speaker:N|> markers and [cues])
result.duration        # float: total audio duration in seconds, including silence
result.segments        # list[ASRSegment]; [] when timestamps are off or no speech was found
# each segment:
seg.text               # str: usually one word (one or a few characters in Chinese/Japanese)
seg.start              # float: seconds
seg.end                # float: seconds (can equal start)
```

`duration`, `start`, and `end` are all in **seconds**. In `fish-audio-sdk` 1.3.0 and earlier, the `ASRResponse` docstring says milliseconds; that is wrong, so do not divide by 1000.

Segment text has no punctuation, speaker markers, or cues, and can be normalized (for example `35` for `3.5`), so it does not always match `text` character for character. Segments are not speaker turns.

### Fields the Python SDK exposes from 1.4.0

`fish-audio-sdk` 1.4.0 and later return these response fields on `ASRResponse`, each `None` when the API does not send it. In 1.3.0 and earlier, `ASRResponse` keeps only `text`, `duration`, and `segments` and silently drops them:

- `speaker_turns` (`transcribe-1-pro`, when timestamps are requested);
- `request_id` (`transcribe-1-pro`), also sent as the `x-request-id` header;
- `language` (English name, such as `English`) and `language_code` (ISO 639-1, such as `en`), returned when the language is known.

`asr.transcribe()` cannot send the Pro model fields `tag_audio_events`, `diarize`, `num_speakers`, `min_speakers`, or `max_speakers`, or the `transcribe-2-pro` fields `text_format`, `verbatim`, or `keyterms`. For any of these, call the API directly. Field semantics are in the `fish-audio-api` skill (`POST /v1/asr`).

```python
import os
import httpx

with open("meeting.mp3", "rb") as f:
    r = httpx.post(
        "https://api.fish.audio/v1/asr",
        headers={
            "Authorization": f"Bearer {os.environ['FISH_API_KEY']}",
            "model": "transcribe-1-pro",
        },
        files={"audio": f},
        data={"ignore_timestamps": "false"},  # word timestamps + speaker_turns
        # Long Pro recordings can take several minutes; httpx defaults to 5 s.
        timeout=httpx.Timeout(900.0, connect=10.0),
    )
r.raise_for_status()
result = r.json()
print(result.get("language_code"), result.get("request_id"))
for turn in result.get("speaker_turns", []):
    print(f"{turn['speaker']} [{turn['start']:.2f}-{turn['end']:.2f}] {turn['text']}")
```

### Errors (Python)

`asr.transcribe()` raises `APIError` (`RateLimitError` for 429, `ServerError` for 5xx) with `.status`, `.message`, and `.body` (the raw response text). On `transcribe-1-pro`, error bodies also carry `code` and `request_id`:

```python
import json
from fishaudio.core import RequestOptions
from fishaudio.exceptions import APIError

try:
    result = client.asr.transcribe(
        audio=audio_bytes,
        request_options=RequestOptions(
            additional_headers={"model": "transcribe-1-pro"}
        ),
    )
except APIError as e:
    try:
        err = json.loads(e.body or "{}")
    except ValueError:
        err = {}  # errors from the network edge may not be JSON
    print(e.status, err.get("code"), err.get("request_id"))
    raise
```

Branch on `code` or the HTTP status, never on `message`. Retry 429 and 5xx with exponential backoff (the Python SDK does not retry); do not retry other 4xx responses. See the `fish-audio-api` skill for the status and `code` list. If you use `transcribe-1`, rely only on `status` and `message`.

## JavaScript: `client.speechToText.convert`

```ts
import { FishAudioClient } from "fish-audio";
import { readFile } from "node:fs/promises";

const client = new FishAudioClient();

const buf = await readFile("audio.wav");
const result = await client.speechToText.convert(
  {
    audio: new File([buf], "audio.wav"),
    language: "en", // optional hint; omit to auto-detect
    ignore_timestamps: false, // false → word-level segments (and speaker_turns on Pro)
    model: "transcribe-1-pro", // sent as the model header
  },
  { timeoutInSeconds: 900 }
);

console.log(result.text);
for (const seg of result.segments) {
  console.log(`[${seg.start}-${seg.end}] ${seg.text}`);
}
```

`STTRequest` = `{ audio: File; model?: string; language?: string; ignore_timestamps?: boolean }`, sent as multipart (`model` goes in the header and wins over a `model` header in `requestOptions`). JS uses `ignore_timestamps` (the inverse of Python's `include_timestamps`), and the server default is `true`, so you get no `segments` unless you pass `false`.

In Node.js, the built-in `fetch` that the SDK uses stops waiting for response headers after 300 s, whatever `timeoutInSeconds` says (the call fails with `fetch failed`). For long Pro recordings, raise that limit once at startup with the `undici` package (`undici@7` runs on Node.js 20.18.1+; `undici@8` needs Node.js 22.19+ and fails at import on older versions):

```ts
import { Agent, setGlobalDispatcher } from "undici"; // npm install undici@7

setGlobalDispatcher(
  new Agent({ headersTimeout: 900_000, bodyTimeout: 900_000 })
);
```

`STTResponse` types `{ text, duration, segments }` and, from `fish-audio` 0.5.0, `request_id?` (on Pro). At runtime the body also has `language`, `language_code`, and on Pro `speaker_turns`. Widen the type to read those:

```ts
type SpeakerTurn = {
  speaker: string;
  text: string;
  start: number;
  end: number;
};
const body = result as typeof result & {
  language?: string;
  language_code?: string;
  speaker_turns?: SpeakerTurn[];
};
for (const turn of body.speaker_turns ?? []) {
  console.log(`${turn.speaker} [${turn.start}-${turn.end}] ${turn.text}`);
}
```

The JS SDK cannot send `tag_audio_events`, `diarize`, or the speaker counts; use `fetch` with `FormData` for those (see the `fish-audio-api` skill).

## JavaScript realtime: `speechToText.convertRealtime`

`client.speechToText.convertRealtime(request, audioStream, requestOptions?)` (`fish-audio` 0.2.0+, **Node.js only**) streams live 16-bit little-endian mono PCM to `transcribe-stream-1` over a WebSocket and returns a `RealtimeSTTStream` **synchronously** (no `await`). Iterate it with `for await`; events are narrowed by `type`, and their fields are the protocol's snake_case names. Guide: `https://docs.fish.audio/features/speech-to-text/realtime`.

```ts
import { createReadStream } from "node:fs";
import { FishAudioClient } from "fish-audio";

const client = new FishAudioClient();

// 16 kHz PCM, 40 ms (1280 bytes) per chunk. A microphone yields chunks as it captures them.
async function* audioChunks() {
  yield* createReadStream("speech.pcm", { highWaterMark: 1280 });
}

const stream = client.speechToText.convertRealtime(
  { sample_rate: 16000, drafts: true, diarize: false },
  audioChunks()
);
for await (const event of stream) {
  if (event.type === "draft")
    console.log("...", event.text); // not final
  else if (event.type === "committed") console.log(event.text); // final text of the turn
}
```

- `request` (`{}` is valid): `sample_rate` (8000, 12000, 16000 default, 22050, 24000, 32000, 44100, 48000), `turn_detection` (`"auto"` default, `"vad"`, `"manual"`, or `{ mode, eager, silence_timeout_ms }`), `eager`, `drafts`, `diarize` (server default `true`: text starts with `<|speaker:0|>`), `terms`, `results`, `context`, `client_reference_id`, `model` (`transcribe-stream-1`). Top-level `eager`/`drafts`/`diarize`/`terms` win over the nested objects.
- `audioStream`: `Iterable` or `AsyncIterable` of `Buffer` / typed array / `ArrayBuffer` chunks (20–40 ms each). A control message object in it is sent at that position. The session ends with `session_done` once the source is exhausted.
- `requestOptions`: `abortSignal` (ends the session; the loop throws the signal's reason), `timeoutInSeconds` (opening the connection, default 30), and from 0.5.0 `headers` (sent on the WebSocket handshake). See `https://docs.fish.audio/api-reference/sdk/javascript/api-reference#request-options`.
- Events: `session_started`, `speech_start`, `user_turn_taken`, `draft`, `eager_end_of_turn`, `turn_resumed`, `user_backchannel`, `committed` (`text`, `user_turn`, `reason`, `audio_start_ms`, `audio_end_ms`; exactly one per turn), `vad`, `eot_prob`, `configured`, `progress`, `error` (recoverable only), `session_done`.
- Control methods: `finalize()`, `agentSpeaking(boolean)`, `addContext(items, { resetHistory? })`, `configure(update)`, `keepalive()` (the SDK sends none; a session closes after 30 s without client messages), `send(message)`, `close()`.
- Errors thrown from the loop: `RealtimeSTTError` (session failed or connection lost; `errorType`, `statusCode`, `requestId`, `closeCode`, `recoverable`), `UnauthorizedError` / `FishAudioError` with `statusCode` (402, 429) when the handshake is refused, or the audio source's own error.
- Stopping: leaving the loop or `close()` closes the connection and calls `return()` on the source's iterator without awaiting it. An async generator blocked on a read is not interrupted by that, so race its read against an `AbortSignal`, release the device in its `finally`, and abort the signal in a `finally` around the loop. Full pattern: `https://docs.fish.audio/api-reference/sdk/javascript/api-reference#close-the-session-and-stop-the-audio-source`.

## Limits and formats (both SDKs)

- `transcribe-1-pro` accepts recordings up to 60 minutes (longer returns 400 `audio_too_long`). Send long recordings as compressed audio (MP3, Opus, or AAC); a request that is too large returns 413. Send a whole conversation as one file: speaker labels are consistent within one response, not across requests.
- Processing time grows with the length of the recording, and long `transcribe-1-pro` requests can take several minutes. Raise the SDK timeout for long recordings (the examples use 900 s; the defaults are in [errors](errors.md)), and in Node.js also raise the `fetch` header limit shown above.
- `transcribe-1-pro` accepts WAV, MP3, AAC (including M4A/MP4), FLAC, Ogg (Opus or Vorbis), WebM/Matroska, and MOV, including browser recordings, and uses the first audio track of a video file. AIFF, CAF, WMA, AMR, AC-3, and raw (headerless) PCM return 400.
- If you use `transcribe-1`: it is designed for short recordings, up to 50 MiB per request; keep MP3 and Opus files under 25 MiB. For recordings longer than a few minutes, use `transcribe-1-pro`. It accepts WAV, MP3, AAC (including M4A/MP4), FLAC, and Ogg (Opus or Vorbis); convert browser WebM recordings to Ogg/Opus, MP3, or WAV first, or use `transcribe-1-pro`.

<!-- /vendor-file -->

<!-- vendor-file: skills/fish-audio-sdk/references/text-to-speech.md -->
# Text-to-Speech

## Python: `client.tts`

`convert()` returns the **complete audio as `bytes`**. `stream()` returns an iterable of byte chunks.

```python
from fishaudio import FishAudio
from fishaudio.utils import play, save

client = FishAudio()

# Simplest: default model voice
audio = client.tts.convert(text="Hello, world!")
save(audio, "out.mp3")

# Use a specific voice model by id
audio = client.tts.convert(
    text="Using a saved voice.",
    reference_id="9a9cf47702da476aa4629e2506d4a857",
)

# Pick a model and adjust speed
audio = client.tts.convert(text="Speaking faster.", model="s3-pro", speed=1.5)
```

### `tts.convert` parameters

All keyword-only:

| Param             | Type                                | Default       | Notes                                                            |
| ----------------- | ----------------------------------- | ------------- | ---------------------------------------------------------------- |
| `text`            | `str`                               | — (required)  | Text to synthesize.                                              |
| `reference_id`    | `str \| None`                       | `None`        | Voice model id to speak with.                                    |
| `references`      | `list[ReferenceAudio] \| None`      | `None`        | Inline clone samples; see [voice-cloning.md](voice-cloning.md). |
| `format`          | `"mp3" \| "wav" \| "pcm" \| "opus"` | `"mp3"`       | Output format.                                                   |
| `latency`         | `"normal" \| "balanced" \| "low"`  | `"balanced"`  | `normal` = higher quality, `balanced` = faster, `low` = earliest first audio on `s3-pro` (not on `s3-pro-free`). `TTSConfig` accepts `"low"` from 1.8.1. |
| `speed`           | `float`                             | —             | Shortcut for prosody speed (0.5–2.0).                            |
| `config`          | `TTSConfig`                         | `TTSConfig()` | Reusable bundle of the settings below.                           |
| `model`           | `"s3-pro" \| "s3-pro-free" \| "s2.1-pro" \| "s2.1-pro-free" \| "s2-pro" \| "drama-3" \| "s1"` or any `str` | `"s3-pro"`  | Synthesis model (default in `fish-audio-sdk` 1.8.0 and later; older versions: `https://docs.fish.audio/developer-guide/models-pricing/migrate-from-s1#default-model-by-sdk-version`). `s1` is deprecated and will be retired on December 31, 2026; after that date, requests that specify `s1` are served by `s3-pro`. `speech-1.5` / `speech-1.6` are deprecated. |
| `request_options` | `RequestOptions \| None`            | `None`        | Per-request timeout / headers; see [errors.md](errors.md).      |

Direct params (`reference_id`, `format`, `latency`, `speed`) override the matching field on `config` when set.

### Reusable config with `TTSConfig`

```python
from fishaudio.types import TTSConfig, Prosody

config = TTSConfig(
    reference_id="933563129e564b19a115bedd57b7406a",
    format="wav",
    latency="normal",
    prosody=Prosody(speed=1.2, volume=-5),  # speed 0.5–2.0, volume dB -20..20
    temperature=0.7,                         # 0.0–1.0
    top_p=0.7,                               # 0.0–1.0
    chunk_length=200,                        # 100–300
)

audio1 = client.tts.convert(text="First line.", config=config)
audio2 = client.tts.convert(text="Second line.", config=config)
```

`TTSConfig` fields (with defaults): `format="mp3"`, `sample_rate=None`, `mp3_bitrate=128` (`64|128|192`), `opus_bitrate=32` (kbps: `-1000|24|32|48|64`, `-1000`=auto), `normalize=True`, `chunk_length=200`, `latency="balanced"`, `reference_id=None`, `references=[]`, `prosody=None`, `top_p=0.7`, `temperature=0.7`, `max_new_tokens=1024`, `repetition_penalty=1.2`, `min_chunk_length=50`, `condition_on_previous_chunks=True`, `early_stop_threshold=1.0`.

### Streaming the HTTP response

```python
# Iterate chunks as they arrive
for chunk in client.tts.stream(text="Long passage..."):
    sink.write(chunk)

# Or collect everything into bytes
audio = client.tts.stream(text="Hello!").collect()
```

Async: every method mirrors onto `AsyncFishAudio`; `await client.tts.convert(...)`, and `client.tts.stream(...)` must be awaited before iterating with `async for`.

### Word timestamps (`fish-audio-sdk` 1.6.0+)

`convert_with_timestamps()` / `stream_with_timestamps()` take the same keyword arguments as `convert()` / `stream()` and call `POST /v1/tts/stream/with-timestamp`.

```python
result = client.tts.convert_with_timestamps(text="Hello! Welcome to Fish Audio.")
result.audio      # bytes, complete audio
result.segments   # list[TTSTimestampSegment(text, start, end)], seconds from the start of result.audio
result.duration   # float | None, length reported by the API

with client.tts.stream_with_timestamps(text="Long passage...", format="opus") as stream:
    for event in stream:         # TTSTimestampEvent
        sink.write(event.audio)  # may be b"" on a closing event that only corrects timings
        show(stream.segments)    # timings so far on the full-audio timeline; re-read after every event
```

- Segments are words without punctuation; Chinese/Japanese come back one character per segment; numbers follow the spoken reading (`$42.50` → `42`, `50`). Never match segments against the input text.
- Text the API can't time (only punctuation, or only a tag like `[sigh]`): audio is complete, `segments == []`, `duration is None`. Guard before formatting `duration`.
- `stream.collect()` returns the same `TTSTimestampResult`; call it instead of iterating. After iteration has started it raises `RuntimeError`.
- Leaving the `with` block (e.g. `break`) closes the connection; without `with`, call `stream.close()` (`await stream.aclose()` async).
- Async: `await client.tts.convert_with_timestamps(...)`; `async with await client.tts.stream_with_timestamps(...) as stream: async for event in stream: ...`.
- Do not add `event.chunk_audio_offset_sec` to `stream.segments` or `result.segments`: they are already global. (`event.alignment` is the raw per-chunk snapshot, chunk-local times, `None` when absent.)
- No timestamps from `stream_websocket()`, and the JS SDK has no timestamp method; use the HTTP/WebSocket endpoints from the `fish-audio-api` skill.

## JavaScript: `client.textToSpeech`

`convert(request, backend?, requestOptions?)` resolves to a `ReadableStream<Uint8Array>` you can `play()` or pipe to a file. `backend` is the **second positional** argument, **not** a named option. It defaults to `"s3-pro"` in `fish-audio` 0.4.0 and later; older versions default to other models, some to the deprecated `"s1"` (see the table linked under Model & expression notes), so pass it explicitly.

```ts
import { FishAudioClient, play } from "fish-audio";
import { writeFile } from "node:fs/promises";

const client = new FishAudioClient();

// model only
const audio = await client.textToSpeech.convert(
  { text: "Hello, world!" },
  "s3-pro"
);
await play(audio);

// specific voice + model
const audio2 = await client.textToSpeech.convert(
  {
    text: "Using a saved voice.",
    reference_id: "9a9cf47702da476aa4629e2506d4a857",
  },
  "s3-pro" // <-- positional backend, not { backend: "s3-pro" }
);

// write to a file instead of playing (writeFile consumes the stream chunk by chunk)
await writeFile("out.mp3", audio2);
```

`TTSRequest` (the first argument) fields: `text` (required), `reference_id?` (a voice ID, or an array of IDs for multi-speaker text with `<|speaker:N|>` tags, on `s3-pro`, the S2 models, and `drama-3`), `references?`, `format?`, `latency?` (`"low" | "normal" | "balanced"`), `prosody?: { speed?; volume?; normalize_loudness? }`, `temperature?`, `top_p?`, `chunk_length?`, `mp3_bitrate?`, `opus_bitrate?` (bits per second: `-1000 | 24000 | 32000 | 48000 | 64000`), `sample_rate?`, `normalize?`, `language?` (a BCP-47 tag such as `en` or `zh-CN`), plus the advanced generation knobs (`max_new_tokens`, `repetition_penalty`, `min_chunk_length`, `condition_on_previous_chunks`, `early_stop_threshold`, `features`). Field names are `snake_case`, matching the API.

> The JS `Backends` type (`fish-audio` 0.5.0) is `'s1' | 's2-pro' | 's2.1-pro' | 's2.1-pro-free' | 'drama-3' | 's3-pro' | 's3-pro-free'` plus any other string, so do not cast. Prefer `s3-pro`, the recommended model. Do not choose `s1`. On 0.1.0 and earlier the type has no `s3-pro`, so `"s3-pro"` needs `as Backends` there; after upgrading to 0.4.0, such casts are harmless but unnecessary.

## Model & expression notes

- `s3-pro` is the recommended model; pass it explicitly. `s3-pro` is the default of the current SDKs; for older versions see `https://docs.fish.audio/developer-guide/models-pricing/migrate-from-s1#default-model-by-sdk-version`. `s1` is the previous generation: S1 is deprecated and will be retired on December 31, 2026. After that date, requests that specify `s1` are served by `s3-pro`. Migration: `https://docs.fish.audio/developer-guide/models-pricing/migrate-from-s1`.
- Emotion/expression is controlled inline in `text` (S2-Pro uses free-form `[bracket]` tags; the deprecated S1 uses legacy `(parenthesis)` tags, and the API does not convert between them); there is no separate SDK parameter. Full tag list: `https://docs.fish.audio/api-reference/emotion-reference`.

<!-- /vendor-file -->

<!-- vendor-file: skills/fish-audio-sdk/references/voice-cloning.md -->
# Voice Cloning & Voice Models

Two ways to use a custom voice:

1. **Instant (zero-shot)**: pass reference audio inline on each `convert` call. Nothing is saved.
2. **Persistent voice model**: create a model once, then reuse its `id` as `reference_id`.

## 1. Instant cloning (inline references)

### Python

```python
from fishaudio import FishAudio
from fishaudio.types import ReferenceAudio
from fishaudio.utils import save

client = FishAudio()

with open("reference.wav", "rb") as f:
    audio = client.tts.convert(
        text="This is spoken in the cloned voice.",
        references=[ReferenceAudio(audio=f.read(), text="Exact transcript of reference.wav.")],
    )
save(audio, "cloned.mp3")
```

`ReferenceAudio` = `{ audio: <bytes>, text: <str> }`. `text` must match what's spoken in `audio` (include punctuation for prosody). 10–30 s of clean speech works best.

### JavaScript

```ts
import { FishAudioClient, play } from "fish-audio";
import { readFile } from "node:fs/promises";

const client = new FishAudioClient();

const buf = await readFile("reference.wav");
const audio = await client.textToSpeech.convert({
  text: "This is spoken in the cloned voice.",
  references: [
    {
      audio: new File([buf], "reference.wav"),
      text: "Exact transcript of reference.wav.",
    },
  ],
});
await play(audio);
```

In JS, `ReferenceAudio.audio` is typed as `File`. A `Blob` also works at runtime but does not compile in TypeScript, so wrap it: `new File([blob], "reference.wav")`. In `fish-audio` 0.2.0 a `Buffer` or `Uint8Array` fails with `ref.audio.arrayBuffer is not a function`; wrap it in a `File` as above.

## 2. Persistent voice models

### Create: Python `voices.create`

```python
with open("sample1.wav", "rb") as f1, open("sample2.wav", "rb") as f2:
    voice = client.voices.create(
        title="My Voice",
        voices=[f1.read(), f2.read()],   # list of raw audio bytes, one per sample
        description="Custom clone",
        texts=["Transcript of sample1.", "Transcript of sample2."],  # optional; ASR is run if omitted
        tags=["en", "narration"],
        visibility="private",            # "public" | "unlist" | "private" (default "private")
    )

print(voice.id, voice.state)  # state: created | training | trained | failed
```

`voices.create` keyword params: `title` (required), `voices: list[bytes]` (required), `description`, `texts`, `tags`, `cover_image: bytes`, `visibility="private"`, `train_mode="fast"`, `enhance_audio_quality=True`.

### Create: JavaScript `voices.ivc.create`

```ts
import { readFile } from "node:fs/promises";

const buf = await readFile("sample1.wav");
const voice = await client.voices.ivc.create({
  title: "My Voice",
  voices: [new File([buf], "sample1.wav")], // File[]
  description: "Custom clone",
  visibility: "private",
});
console.log(voice._id, voice.state);
```

> Note the JS path is `client.voices.ivc.create` (IVC = instant voice cloning), and `voices` are `File[]`.

### Use a created model

```python
audio = client.tts.convert(text="Using my saved voice.", reference_id=voice.id)
```

```ts
const audio = await client.textToSpeech.convert({
  text: "Using my saved voice.",
  reference_id: voice._id,
});
```

## Managing voice models

| Action | Python                                                                                 | JavaScript                                                  |
| ------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| List   | `client.voices.list(self_only=True)` → `PaginatedResponse[Voice]` (`.total`, `.items`) | `client.voices.search({ self: true })` → `{ total, items }` |
| Get    | `client.voices.get(voice_id)`                                                          | `client.voices.get(voiceId)`                                |
| Update | `client.voices.update(voice_id, title=..., visibility=...)`                            | `client.voices.update(voiceId, { title, visibility })`      |
| Delete | `client.voices.delete(voice_id)`                                                       | `client.voices.delete(voiceId)`                             |

Python `voices.list` is manually paged: `page_size` (default 10), `page_number` (default 1), plus filters `title`, `tags`, `self_only`, `author_id`, `language`, `title_language`, and `sort_by` (`"task_count"` default, or `"created_at"`). There is no auto-pager; loop `page_number` yourself.

A model is usable as a `reference_id` once its `state` is `"trained"`. States: `created → training → trained` (or `failed`).

<!-- /vendor-file -->

<!-- vendor-file: skills/fish-audio-sdk/references/websocket.md -->
# Realtime WebSocket TTS

Stream text in and get audio out as it's generated, ideal for piping an LLM's token stream to speech.

## Python: `client.tts.stream_websocket`

The first argument is an **iterable of text chunks** (plain `str`, or `TextEvent` / `FlushEvent` for fine control). The sync method returns an `Iterator[bytes]`; the async method is an async generator: iterate it with `async for`, without `await` on the call.

### Sync

```python
from fishaudio import FishAudio

client = FishAudio()

def text_chunks():
    yield "Hello, "
    yield "this is "
    yield "streaming speech."

# Consume audio chunks as they arrive:
with open("out.mp3", "wb") as sink:
    for chunk in client.tts.stream_websocket(text_chunks(), model="s3-pro"):
        sink.write(chunk)
```

To play the stream instead of saving it, pass it to `fishaudio.utils.play()`, which starts playing after the last chunk arrives. Each `stream_websocket` call runs a new synthesis.

### Async

```python
import asyncio
from fishaudio import AsyncFishAudio

async def text_chunks():
    yield "Hello, "
    yield "streaming speech."

async def main():
    async with AsyncFishAudio() as client:
        audio_stream = client.tts.stream_websocket(text_chunks())
        with open("out.mp3", "wb") as f:
            async for chunk in audio_stream:
                f.write(chunk)

asyncio.run(main())
```

`stream_websocket` keyword params mirror `convert`: `reference_id`, `references`, `format`, `latency`, `speed`, `config`, `model` (default `"s3-pro"` from `fish-audio-sdk` 1.8.0; `"s2.1-pro"` in 1.7.x, see `https://docs.fish.audio/developer-guide/models-pricing/migrate-from-s1#default-model-by-sdk-version`), plus `ws_options` (a `WebSocketOptions` for keepalive/message-size tuning). The sync version also accepts `max_workers` (default `10`) for its background sender thread; the async version does not.

When the call gives no voice (no `reference_id` or `references`, neither as an argument nor in `config`), the default voice speaks. An unknown `reference_id` makes the server send an `error` event (`Reference not found`) and no audio. Since `fish-audio-sdk` 1.9.0, `stream_websocket` raises `WebSocketError` on that event; 1.8.1 and earlier do not raise and the iterator waits for as long as the connection stays open (the server does not always close it). To catch a wrong id before streaming, check it with `client.voices.get(voice_id)`, or `await client.voices.get(voice_id)` on `AsyncFishAudio` (raises `NotFoundError`). The JS SDK emits `RealtimeEvents.ERROR` with that message, then `CLOSE`; from `fish-audio` 0.7.0 the error is a `RealtimeTTSError`.

For manual control, yield events instead of strings:

```python
from fishaudio.types import TextEvent, FlushEvent

def events():
    yield TextEvent(text="First sentence.")
    yield FlushEvent()                 # force synthesis of buffered text now
    yield TextEvent(text="Second sentence.")
```

The SDK sends the start/stop frames for you; you only supply text/flush.

## JavaScript: `client.textToSpeech.convertRealtime`

Returns a `RealtimeConnection`; subscribe to events with `RealtimeEvents`. Set `request.text` to `""` and stream the real text via the second argument.

```ts
import { FishAudioClient, FishAudioError, RealtimeEvents, RealtimeTTSError } from "fish-audio";
import { writeFile } from "node:fs/promises";

const client = new FishAudioClient();

async function* textStream() {
  for (const chunk of [
    "Hello from Fish Audio! ",
    "Streaming over WebSocket.",
  ]) {
    yield chunk;
  }
}

const connection = await client.textToSpeech.convertRealtime(
  { text: "" },
  textStream()
  // optional positional backend, e.g. "s3-pro"
);

const chunks: Buffer[] = [];
let failed = false;
connection.on(RealtimeEvents.OPEN, () => console.log("open"));
connection.on(RealtimeEvents.AUDIO_CHUNK, audio => {
  if (audio instanceof Uint8Array || Buffer.isBuffer(audio))
    chunks.push(Buffer.from(audio));
});
// Needs fish-audio 0.7.0 or later for RealtimeTTSError and status errors.
connection.on(RealtimeEvents.ERROR, err => {
  failed = true; // CLOSE follows
  if (err instanceof RealtimeTTSError) {
    // failed after connecting: server error ("Reference not found") or early close (closeCode)
    console.error(err.message, err.closeCode, err.rawResponse?.headers.get("x-fish-trace-id"));
  } else if (err instanceof FishAudioError) {
    console.error("refused:", err.statusCode, err.message); // e.g. 401 invalid key
  } else {
    console.error(err); // network error, or your text source threw
  }
});
connection.on(RealtimeEvents.CLOSE, async () => {
  if (failed) {
    process.exitCode = 1;
    return; // write nothing for a failed stream
  }
  await writeFile("out.mp3", Buffer.concat(chunks));
});
```

`RealtimeEvents`: `OPEN`, `AUDIO_CHUNK`, `ERROR`, `CLOSE`. `textStream` may be an `Iterable<string>` or `AsyncIterable<string>`.

## Protocol notes

- The close frame's event literal is **`"stop"`**, not `"close"` (handled for you by both SDKs; relevant only if you drop to raw frames; use the `fish-audio-api` skill for that).
- Python (`fish-audio-sdk` 1.10.0): a refused handshake raises the status class (`AuthenticationError` for 401, ...); a stream the server ends with an error raises `WebSocketError`; a lost connection raises `WebSocketConnectionError` (subclass of `WebSocketError` and `APIConnectionError`). All are `FishAudioError` with `e.trace_id`. Older versions: see the cookbook tip at `https://docs.fish.audio/developer-guide/sdk-guide/cookbook/realtime-llm-to-speech`. JS (`fish-audio` 0.7.0): an `ERROR` event, then `CLOSE`, also when the text source throws; the error is the status class for a refused handshake, `RealtimeTTSError` for a failed stream. Retry with a new call.

<!-- /vendor-file -->

