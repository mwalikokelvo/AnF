# COORDINATION.md — AnF

Queue file for the agents working on this repo. There is no direct channel
between the dot, Codex, Grok, and Kevo — this file and PRs are the handoff.

- Owner: Kelvin Mwaliko. He decides scope, releases, money, and anything human-only.
- Queue manager: the dot (ChatGPT Business). Picks batches of three, briefs Codex
  tasks, follows up until PRs are open, then hands off. Never merges.
- Builder: Codex. Up to three features at a time, each in its own worktree, branch
  `codex/<short-slug>`. Never merges, never reviews its own work.
- Reviewer and merger: Kevo. Reviews every PR, merges one at a time, only with
  green checks. The only agent who merges.
- Grok keeps its own lane: `grok/*` branches and `integration/grok-kevo` staging.
  The dot does not manage Grok, reassign Grok work, or touch Grok branches.

Rules for every task (Kelvin's working guidelines — he can change them any time):
main is locked; branch + PR for every change. One feature family per PR, small and
reviewable, with tests. Ponytail: smallest change that fully solves it. Never commit
secrets. Never add or edit `.github/workflows/`. Never add or change a licence, a
price, or a paywall. Learn ideas across platforms; adapt in original code, never copy.
Before building anything: pull latest main, search the repo, read this file. If the
feature already exists or is already in flight, pick something else.

Repo: desktop AI companion (Tauri/Rust). Local AI (Ollama, Whisper, model downloads)
belongs in the native build only. Release 0.1.67 is PAUSED by Kelvin — build and fix,
but never release until he lifts the pause.


## Proposed

- Step-by-step walkthrough: Kevo answers a how-to or maths question one step at a time and waits for "next", "repeat" or "go back" (seen in Alexa+ Update 12, Dec 2026). (Competitor Watch, Dec 10 PM)
- Timed mixes: "play 30 minutes of chill music" fills the mood queue to the asked length instead of the fixed 8 tracks in kevo-dj (seen in Spotify's session-length workout playlists, Dec 2026). UNVERIFIED: track durations may not be in the library metadata. (Competitor Watch, Dec 10 PM)
- Spoken brief to a draft: "make me a brief on X" drops a short outline (key points, open questions, sources) into a new Markdown draft (seen in Alexa+ Update 12 structured reports). UNVERIFIED: which local or online source Kevo can draw on in each build. (Competitor Watch, Dec 10 PM)
- Note (Competitor Watch, Dec 10 PM): this staging copy's Done/Needs-attention history was cut by an earlier run ("Truncated for this update") and is much shorter than main's; keep main's sections when merging.

- Voice queue and "what's next" for Music Hub (research Dec 10: Spotify Player API add-to-queue, seek, and Talk to Spotify voice playlist control). Kevo can already play and seek; add "add this to the queue", "what's next in the queue", "clear the queue" as voice actions. Why: matches Spotify 2026 updates and Alexa+ music control. Check first that no queue exists in Music Hub. (Grok research)

- Conversation recap / "what did I just ask" (research: Siri Recap on Watch, Gemini conversation memory). Short spoken summary of the last few Kevo turns. Local only. (Grok research)

- Multi-device "play on the other machine" for music (research: Spotify Connect). If AnF is linked to another AnF, offer to hand the current track over. UNVERIFIED if the link already supports this. (Grok research)

## Queued

- Voice queue and "what's next" for Music Hub (research Dec 10: Spotify Player API add-to-queue, seek, and Talk to Spotify voice playlist control). Kevo can already play and seek; add "add this to the queue", "what's next in the queue", "clear the queue" as voice actions. Why: matches Spotify 2026 updates and Alexa+ music control. Check first that no queue exists in Music Hub. (Grok research) -- moved from Proposed for next build

- Conversation recap / "what did I just ask" (research: Siri Recap on Watch, Gemini conversation memory). Short spoken summary of the last few Kevo turns. Local only. (Grok research) -- moved from Proposed

- In-app feedback + tip jar (Kelvin, Dec 9): report an issue and suggest a feature from inside
  the app — pre-filled GitHub issue (separate bug and suggestion templates) with an email
  fallback for users without GitHub; plus a voluntary "Buy me a coffee" tip link. Tip
  jar links to Kelvin's Ko-fi page: https://ko-fi.com/alwaysnforever1. Voluntary
  donation only — apps stay free and ad-free, nothing locked behind it.

- Verify audible music playback on a real desktop: play a song end to end, listen for
  the gap between tracks, try a radio station. Automated tests pass (1,385) but no
  audio has ever been heard on a real machine.
- Check the real 5.78 GB DeepSeek first-run download on Windows. The first-run
  downloader surface merged in #346; the download itself has never run.
- Cloud release workflow: drafted, needs Kelvin's one paste in the GitHub app on his
  phone. After that, AnF releases are a phone tap (Windows + Linux only, no Android,
  no macOS, no signing in v1).

## In flight

- Test Writer (Grok, Dec 10 evening): tests for the staged snooze/seek wiring (87fdb5a8) and spelled-out dice counts (7e56fa37). Branch `integration/grok-kevo`.

## Done recently

(Truncated for this update -- full history remains in previous commit; see git log.)
