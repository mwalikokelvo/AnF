# Voice Studio — honest local version of the free cloud TTS tools

Studied reel (33s): "You don't need to pay for ElevenLabs anymore" —
Speechma (400+ voices / 60 languages / unlimited / no sign-up), Lovevoice
(~300 voices / 70+ languages / unlimited free), NaturalReader (200+ voices
+ voice cloning), comment "voice" for links. Claims were checked against
primary pages Dec 23–27, 2026; the full study lives in the coordination
spine (`studies/free-tts-alternatives-20261223/`, updated Dec 27).

## Claim truth

- **Speechma — mostly true.** Primary FAQ: 2,300+ voices, 75+ languages,
  no account, MP3, commercial use included. Limits the reel omits: 2,000
  characters per conversion (1,000 for character voices), a 5-digit
  security code every generation, ads. "Unlimited" = unlimited conversions
  with manual stitching; automation/captcha-solving is banned, API paid.
- **Lovevoice — misleading.** Counts match; "unlimited free" does not.
  Free guest box is 1,000 characters, sign-in for more, commercial rights
  only on paid one-time character packs (1 char = 1 credit, MP3 only,
  files stored 24h, 20,000 chars/conversion).
- **NaturalReader — false for publishing.** Library + cloning exist; free
  is personal listening with daily caps and no MP3. Publishing needs the
  separate Commercial product with per-character credits.

Adjacent surface found on primary pages (Speechma FAQ): pause tags,
speaking styles, character voices, voice design, voice changer, AI
dubbing, speech-to-text with SRT, Music Studio (music/song/lyrics/SFX/
vocal remover/voice cover), download-all ZIP, local-browser history,
free audiobooks. Lovevoice adds file-to-speech and speed/pitch/volume.
NaturalReader adds consent-gated cloning and document reading.

## What was built (original, local)

`shared/domain/voice-studio.ts` + dashboard panel
`windows/src/workspace/voice-studio-panel.ts`:

- Paste/write/import (.txt/.md/.srt/.vtt/.html; PDF/DOC refused honestly)
  a long script; it chunks itself at sentence boundaries under a cap,
  honouring `[break 2s]` pause tags and `Speaker: line` dialogue.
- Estimate before anything plays: characters, words, minutes, chunk
  counts at cloud caps, Lovevoice/NaturalReader credit cost.
- Voice library over real device voices: search, language filter
  (Spanish slice included), on-device-only filter (on by default), preview,
  favourites, persisted selection. Stock synthetic voice — never the voice
  pack. Synthesis itself is local-only, not just the list: every utterance
  re-resolves a known on-device (`localService`) voice, a selected network,
  unknown-locality or stale voice is refused with nothing spoken and no
  silent fallback, and network voices stay listed for reference but are
  never used — that is what makes "nothing is uploaded" true. Playback
  runs on the queue/voice snapshot approved at Play (mid-run edits cannot
  substitute remaining chunks), and an utterance error stops the queue
  truthfully instead of advancing to "Finished".
- Speaking-style presets + speed/pitch, pronunciation respellings,
  play/pause/resume/stop queue with pause gaps, local history.
- Export packet: licence receipt + chunks + script (.md) and
  estimated-timing subtitles (.srt). No MP3 is claimed — device speech
  cannot be saved as audio here.
- Own-voice clone gate (consent + own-voice/written permission +
  5–30s sample check) writing a job packet; voice-design brief;
  job packets for changer/dub/transcribe/music/song/SFX/vocal-remove/
  voice-cover with known limits. No engine is faked, nothing uploads.
- In-panel truth table for the three services.

## Allocation to sister apps (spine queue cards)

- AnFBooks: chunk queue + stock-voice labelling for the labelled stock
  fallback; pack narration stays local/pre-rendered, never cloud.
- AnFSpanish: `es` voice filter + slow playback for own-sentence
  listening clips; ears verdict still owed.
- KevoRoom: voice job packets as shareable errand artefacts.
- Spine: claim-truth + licence-snapshot ritual per production batch.

## Boundaries

No comment-for-links, no sign-up, no captcha-solving, no scraping of the
services, no spending, no pack/private/book text to any cloud TTS.
Device voices and ears UNVERIFIED until heard on the owner's devices.
