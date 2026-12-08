## Unreleased — Verified offline model download

- CI phrase gate harness: llama-server context raised 8192 → 16384 (the gate prompt is already ~8,650 tokens, so PR #340 failed deterministically with every request over context) and the phrase test's `fetch` to the local model now has an explicit 600 s timeout instead of undici's 300 s default, which aborted the cold-cache first call in the PR #339 rerun. No phrase-list, threshold or production voice-code change.
- CI phrase-gate harness, round 2: PR #341's 600 s `AbortSignal` did not work — a signal can only abort a fetch earlier, never extend undici's built-in 300 s headers timeout (proven locally: a 600 s signal against 305 s of delayed headers still aborts at 300 s), so #339/#340 still failed on the movie phrase at ~301 s. The phrase and perf suites' gate fetches now carry a custom undici dispatcher (`headersTimeout`/`bodyTimeout` 900 s, covering the ~665 s cold prompt on the slowest 13 tok/s runner) with the signal raised to match; `undici` is now an explicit devDependency (7.30.5). No phrase-list, threshold, production-code or llama-server-context change.
- Crypto prices by voice: "crypto price of Bitcoin", "what's the price of Ethereum", "solana price" — current USD price plus 24-hour change from CoinGecko's no-key public API, through the shared online lookup with a timeout; unknown coins and an unreachable service are refused honestly instead of guessed. Canonical pick for audit row 15 (the `grok/kevo-discovery-features` family, rebuilt on the repo's `node:test` runner).
- Stock quotes by voice: "stock price of AAPL", "what's the stock price of MSFT" — latest quote from Yahoo Finance's no-key chart API, through the shared online lookup with a timeout; unknown tickers and an unreachable service are refused honestly instead of guessed. Canonical pick for audit row 16 (the `grok/kevo-spotify-news-stocks` family) — reworked off Stooq, whose CSV endpoint answers 404 / sits behind a JavaScript challenge, onto Yahoo, verified live.
- Football scores by voice: "what's the score", "football scores", "live scores" — today's Premier League results from ESPN's no-key scoreboard API, through the shared online lookup with a timeout; a day with no matches and an unreachable service are refused honestly instead of guessed. Canonical pick for audit row 13 (the `grok/kevo-news-sports-briefing` family) — reworked off its static 2024-25 season file, which is historical data, not live scores, onto ESPN, verified live.
- Multi-day forecast and rain chance by voice: "what's the weather this week (in Nairobi)", "7-day forecast", "will it rain tomorrow" — seven days of high/low plus each day's precipitation probability from Open-Meteo's no-key daily forecast (same geocoding and weather switch as weather; no new CSP host), and today's/tomorrow's rain chance as a percentage; a day whose probability the service did not send says no rain chance instead of inventing one. Canonical pick for audit row 28 (the `grok/kevo-radio-weather-briefing-2026` family, rebuilt on the repo's `node:test` runner).
- Sunrise and sunset by voice: "when does the sun set today", "what time is sunrise (in Nairobi tomorrow)", "sunrise and sunset times" — the place's local times from Open-Meteo's no-key daily sunrise/sunset (same geocoding and weather switch as weather; no new CSP host); only the half asked for is spoken, and a missing time is refused instead of guessed. Checked before the clock, whose "what time" match would otherwise answer "what time is sunset" with the time here. Canonical pick for audit row 22 (the `grok/kevo-weather-news-joke` family, rebuilt on the repo's `node:test` runner).
- Multi-action chaining by voice: "pause the music and tell me the time", "turn on the lights and play music", "play music and shuffle" — one utterance runs as two sequential actions through the existing dispatcher: the splitter now recognises the dispatcher's command starters (shopping/todo adds, alarms, reminders, pomodoro, stopwatch, habits, air quality, holiday, forecast, rain, sun times, crypto/stock prices, scores, lyrics, podcasts, shuffle/repeat, lists, news, translation, spelling and more) instead of only its original fixed verb list, and the joined reply names a part that was not understood or that failed instead of claiming success for an action that did not run. Two actions, explicit "and"/"and then" only; song titles such as "rock and roll" still stay one request. The weather family's blocked-by-switch replies now also carry `status: 'failure'`, like the holiday and crypto ones, so a chained failure is visible in the combined result. Canonical pick for audit row 12 (the `grok/kevo-chain-playlist-digest-20261201` family, rebuilt on the repo's `node:test` runner).
- Voice playlist builder: "create a playlist called Chill", "make a playlist of Adele" (fills it from library matches), "add Hello to playlist Chill" (creates the playlist when needed, resolves the track from the library or the top streaming hit), "play playlist Chill" and "list my playlists" — persisted through the Music Hub's existing IndexedDB playlist store, so a playlist built by voice comes back with its tracks after a reload via the Phase 1 stream rehydration instead of "Empty playlist". Canonical pick for audit row 4 (the `grok/kevo-clipboard-playlist-status` family, rebuilt on the repo's `node:test` runner).
- Voice shuffle / repeat: "shuffle the queue", "turn shuffle on/off", "repeat this song", "repeat all", "turn repeat off" and "is shuffle on" — wired to the same shuffle/repeat state as the Music Hub's Shuffle and Repeat buttons, so voice and UI never disagree. Bare "repeat" still means "say that again". Canonical pick for audit row 30 (the `grok/kevo-spotify-weather-controls` family, whose volume half already landed).
- Listening stats by voice: "what have I been listening to most", "most played artists", "how much music have I listened to", "my listening stats" — most-played tracks/artists and total listening time from the Music Hub's real heard-seconds record and library metadata; with no history Kevo says so instead of inventing a favourite. Canonical pick for audit row 24 (the `grok/kevo-air-quality-news-music-stats` family, rebuilt on the repo's `node:test` runner).

- Voice Pomodoro / focus timer: "start a pomodoro for 25 minutes", status, extend, pause, resume and cancel, wired to the dashboard's existing Pomodoro engine (`windows/src/workspace/pomodoro.ts`, plus an `extend()` method on the engine) via the voice dispatcher and `KEVO_ACTIONS`.
- Lyrics by voice: "what are the lyrics", "lyrics to Bohemian Rhapsody by Queen" — Kevo reads the opening lines for the current track (or a named song) from LRCLIB, the Music Hub's existing lyrics provider; when it has no lyrics, Kevo says so instead of inventing any. Full lyrics stay in the Music Hub.
- Podcast search by voice: "search podcasts for Roman history", "find a podcast about space" — real shows from the iTunes Search API (already in the Tauri CSP), top 3 read aloud; an empty result says so honestly.
- Spotify web search by voice: "search Spotify for Daft Punk", "find Adele on Spotify" — URL-only (no Spotify API key, no Spotify Connect): opens a real Spotify search page in the browser and says so; never claims playback.
- Alarms by voice: "wake me at 7 AM", "set an alarm for 7 AM every day", list and cancel — a thin wrapper over the existing reminder system, so alarms persist in the schedule store and fire through the reminder alerts (the `grok/kevo-weather-alarm-habit` in-memory alarm list, which never fired, was not used).
- To-do list by voice: "add X to my to-do list", list, complete by name or number ("complete task 2"), clear completed, clear all (with confirmation) — its own list persisted like the shopping list, since the dashboard's tasks are checkboxes in vault drafts, not a list store (the `grok/kevo-shopping-todo-pomodoro` version was rewritten on the repo's `node:test` runner with the shopping module's storage guards).
- Wire Kevo's air-quality and next-holiday answers: "what's the air quality (in Nairobi)" and "how's the air in Nairobi" use the same Open-Meteo geocoding and weather switch as weather, and "when is the next holiday" answers from Nager.Date (default country US). The `getAirQuality`/`getNextHoliday` helpers from #312 are now called from the voice dispatcher instead of sitting unused.
- DJ / mood queue by voice: "play something upbeat", "play a chill mix", "DJ for my workout", "play something to sleep to" — builds an 8-track queue from the Music Hub library matched on genre tags (upbeat, chill, focus, workout, party, sleep), played through the hub's real queue; when the library has no genre tags for the mood, the queue is a deterministic shuffle and Kevo says so instead of pretending the picks were matched. No BPM or energy field exists in the library metadata, so none is used or invented. Canonical pick for audit row 10 (the `grok/kevo-focus-dj-context-2026-12` family, rebuilt on the repo's `node:test` runner).
- Internet radio search by voice: "find a jazz radio station", "play a news radio station" — up to 3 real stations (name, country, bitrate) from Radio Browser's no-key API by tag then by name, across its mirrors, through the shared online lookup with a timeout; the three Radio Browser mirrors are now in the Tauri CSP `connect-src`. Search only: live radio still cannot play in the desktop app (station hosts are not in `media-src` and Rust downloads the whole infinite stream first), so Kevo names the station and says the Phase 3 streaming fix is still needed instead of claiming playback. Canonical pick for audit row 9 (the `grok/kevo-radio-weather-briefing-2026` family, rebuilt on the repo's `node:test` runner).
- Online music discovery by voice: "find new music like Adele", "discover songs about love" — up to 3 real tracks (artist, title, source) from Audius and the iTunes Search API, both already in the Tauri CSP, through the shared online lookup with a timeout; a service that does not answer is skipped when the other answers, and neither answering is refused honestly instead of inventing a track. Discovery only: it names tracks, never claims playback. Canonical pick for audit row 25 (the `grok/kevo-discovery-features` family, rebuilt on the repo's `node:test` runner).

- Bump Tauri 2.12.7 → 2.13.0 (npm `@tauri-apps/api`/`cli` 2.12.x → 2.13.0, `@codemirror/lang-markdown` 6.5.2 → 6.5.3, `music-metadata` 12.8.4 → 12.8.5) and the Rust lockfile to match, including the required `gtk` 0.18 → 0.19 bump in `windows/src-tauri/Cargo.toml` (Tauri 2.13 needs gtk 0.19; the old 0.18 pin conflicted). Supersedes #321, which bumped only the npm side and left `Cargo.lock` on Tauri 2.12.7.
- Qwen3 0.6B and 1.7B (Q8_0 GGUF) can now be downloaded from huggingface.co in Settings > Offline models. Rust owns the pinned URL, size and SHA-256; the file streams to `local-ai/models/*.part`, is hashed, and is renamed into place only if the hash matches. Interrupted downloads resume; a mismatch deletes the file.
- Redirects are limited to Hugging Face storage hosts and every hop is checked and DNS-pinned to public addresses. The webview CSP is unchanged.
- Other catalog models carry no hash or URL and stay "Not available yet". Answers show the real model file name only when a verified file serves the slot.
- No model weights have been downloaded from a real network in CI or tests; see PR for what was exercised.

- Vendor 14 agent skills from agenticskills.io into `build-loop/` (superpowers, Sentry, Vercel, Google rust-skills) with a per-partner install sheet; fix the updater's repo-basename clone collision (anthropics/skills vs getsentry/skills).
- Music Hub: streamed tracks now survive a reload — when a stream is resolved its metadata (title, artist, stream URL, duration, source) is remembered in the existing stream cache, and the queue, current track and saved playlists rehydrate from it instead of coming back "Empty playlist". Voice "play X" no longer confirms a 30-second preview as playing: it returns false and Kevo says only a 30-second clip is available, and Next/previous skips preview-only tracks instead of stalling at the end of a track. Review fixes: Audius/Subsonic tracks queued from the streaming tab or voice rehydrate under their queued id, the saved queue is rehydrated at startup, Archive resolutions persist, audiobook follow parts keep their kind, and a local preview is re-resolved before giving up.
- Habit tracker by voice ("add reading to my habits", "check off reading", "list my habits"): habits persist in localStorage like the shopping list, and a streak counts consecutive calendar days only — checking off twice in one day does not inflate it, and a missed day restarts it at 1.
- Stopwatch by voice ("start the stopwatch", "stop the stopwatch", "stopwatch status", "lap", "reset the stopwatch"): real elapsed time from `Date.now()`, with pause/resume keeping the accumulated time.
- Days-until / date math by voice ("how many days until Christmas?", "what day is it in 10 days?"): calendar-day counting for named holidays (fixed dates, plus Thanksgiving as the fourth Thursday of November and Easter via the Gregorian computus) and arbitrary dates (ISO or "March 15, 2027"); unknown named events are refused honestly instead of guessed.

- Fix `windows/scripts/prepare-linux.mjs` failing as a non-root user: both tar extractions (llama runtime and Vulkan runtime) now pass `--no-same-owner`, so tar no longer tries to restore the archive's uid/gid (`Cannot change ownership to uid 1001, gid 1001`).

## 0.1.21 — Music Hub

- Add a responsive charcoal/mint Music Hub with artwork, search, local imports, listening history, playlists and a persistent player.
- Retain local listening state, shuffle/repeat modes and playlists; coordinate playback with the separate Audio Studio.
- Add a persistent native Spotube dock with track status and play/pause/previous/next controls; await pause acknowledgements before Android background playback starts. Native bridge fixtures pass; installed streaming remains unverified.
- Allow local blob audio in Android's content security policy while retaining the external-media restriction.
- Add pinned, opt-in native Spotube adapters and review-build workflows for Android and Windows. Native installed verification is pending; standard builds do not claim embedded Spotube.
- Keep the existing app IDs, browser stores, vault identities and installation records.

## 0.1.20 — AnF for Android and Windows

- Rebrand app labels, windows, tray, shortcuts, icons and new downloads/exports to AnF.
- Introduce coordinated light/dark themes, section icons, clearer navigation, modern cards and responsive mobile controls.
- Follow the device theme by default while keeping saved appearance preferences.
- Preserve existing app/data identities, encrypted-backup compatibility and Windows installation records during the rename.

# Changelog

## 0.1.4 — October 3, 2026

- See what Claude is editing, live: each file edit shows up in the session ticker with its +N −M lines, and a click opens the diff right in the notch (#177)
- When Claude finishes, the session card shows its final message instead of the last step, without the shimmer (#177, #179)
- GitHub pill: your open pull requests with their CI status, the pull requests waiting for your review, and the CI of the default branch of your recent repos. Click a row for the list, then an item to open it on github.com (#181)
- GitHub alerts: a badge and a sound when the CI of one of your pull requests turns red or green, when a default branch breaks, or when someone requests your review. Fast CI runs are caught too, and the card refreshes when you open it (#181, #185)
- Your GitHub contribution grid: the last 7 days in the GitHub card header, click it for the past 23 weeks, and click a day for its count (#187)
- The GitHub token needs read access to pull requests and CI: a classic token with the repo scope, or a fine-grained token with read access to Pull requests, Commit statuses and Actions (#181)
- The finished view no longer overflows the card (#179)

## 0.1.3 — October 3, 2026

- Answer Claude's questions from the notch: when Claude Code asks a multiple-choice question, pick an option or type your own answer right in the island, and Reply in terminal hands it back. Update your hooks in Settings to turn it on (#165) — thanks @Vega8991 for the idea (#94)
- Claude plan usage (GitHub build): turn on Settings → Agents → Plan usage to see your 5-hour and weekly limits in a small pill in the notch header, and click it for the details and reset times. Pro and Max plans; your current status line keeps working (#159)
- Chat with local models through Ollama or LM Studio, no API key needed: connect them in Settings → Chat → Local models. Answers stream in, and thinking blocks stay hidden (#156)
- Markdown in chat answers: bold, lists, headings, quotes, and code blocks with a copy button. Links open only when they are web links (#156)
- Apple Music (GitHub build): see what is playing in the notch, play, pause and skip on hover, and Mochi dances along (#144, #153)
- Settings are now organized in a sidebar (#153)
- The chat greets you by your own first name (#154)

## 0.1.2 — October 2, 2026

- Codex support (GitHub build): sessions show up live on the Codex pill, and permission requests get Allow and Deny in the notch. Install from Settings → Codex Hooks, then trust the hooks once with /hooks in Codex (#130) — thanks @lacatu5
- Cursor: Claude Code started in Cursor's terminal shows up on the Cursor pill, and you can answer its permission requests from the notch (#120).
- Pick your main coding tool in Settings → Active pills: VS Code, Cursor, Codex or Antigravity (Codex and Antigravity: GitHub build). It stays on and no longer takes one of the 4 slots (#120).
- The permission card stays in the notch until you answer it: the mouse no longer folds it, and reopening the island shows the request again (#117).
- The permission card also shows when the island is already open, and the pill you were on comes back once you answer (#120).

## 0.1.1 — October 2, 2026

- Declare the tools you use in Settings: Gemini CLI, Antigravity, Anthropic, Google AI and OpenAI pills join the existing ones (Cursor and Codex pills are coming soon), and you pick the main pill.
- Chat now supports Google AI (Gemini) and OpenAI in addition to Anthropic; switch provider and model by clicking the model name in the chat view, on macOS.
- Linux version: the Tauri app now builds for Linux too (AppImage, .deb, .rpm), with the island as a layer-shell overlay on Wayland and Claude Code hooks over a private Unix socket (#21) — thanks @Davy133
- Compact island on screens without a notch (#22) — thanks @Kamasoutra
- Only web links (http/https) open from the notch; other kinds of links from Claude or integrations are ignored (#16) — thanks @Cris1670
- Hook socket limited to your own user account, with size and time limits; logs no longer keep commands, n8n data or full URLs, and stay under 1 MB (#16) — thanks @Cris1670 and @Vignesh-Thangamariappan
- The island always reopens after folding, and Settings opens below it, resizable — thanks @rouderz
- Choose the Claude model for the chat in Settings; the list comes from your Anthropic account, and Claude Sonnet 4.6 stays the default — thanks @rouderz
- Windows build artifacts are now downloadable from a manual CI run — thanks @MysJofR
- Any agent can talk to Mochi: tag a hook payload with `coucou_agent` (e.g. `nb-hook --agent my-agent`) and it gets its own pill in the island (#7, #9) — thanks @lacatu5
- Gemini CLI and Antigravity (agy) hook support on macOS: install from Settings and their sessions show up in the island — thanks @corefusiion

## Unreleased — Kevo weather, news and local recommendations
- Weather reuses the existing Open-Meteo implementation (place names, tomorrow, on/off switch); no duplicate weather module.
- BBC RSS headlines, wired into the voice dispatcher and the action list behind the online lookups switch; the BBC feed host is in the Tauri CSP.
- Local library similar-track recommendations ("play something like this"), from the Music Hub library by artist, genre and album.
