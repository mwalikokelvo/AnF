# COORDINATION.md — AnF

## Open claim — a holder never blocks (Dec 14, 2026)

A queued item held, assigned, paused, or reserved for Codex — or anyone —
does **not** block Grok bot, Kevo, or anyone the user sends. Anyone the user
sends may claim and build any queued item, including one naming another
holder. This supersedes any "holds / assigned / paused / no duplicate
assignee / resume the same task" language below; holder names are a
suggestion, never a lock.

- Claim by moving the item to In flight with your name + date in the same
  PR/commit that starts the work. No permission or handoff needed.
- If the holder is idle or stale, take it. Never report "built nothing
  because X holds it" — build it, or name a real blocker (gate, user-only
  decision, failing proof), never the holder.
- First merged PR wins. Duplicate PRs are closed referencing the winner;
  salvage anything better from the duplicate before closing.
- Unchanged: Prompt Pyramid gate (ungated = Proposed, unclaimable),
  branch + PR, merge only green after independent review, one at a time,
  Ponytail, hazard branches never merge, no secrets, no spending.

Queue file for the agents working on this repo. There is no direct channel
between the dot, Codex, Grok, and Kevo — this file and PRs are the handoff.

- Owner: Always&Forever. The user decides scope, releases, money, and anything human-only.
- Queue manager: the dot (ChatGPT Business). Picks batches of three, briefs Codex
  tasks, follows up until PRs are open, then hands off. Never merges.
- Builder: Codex. Up to three features at a time, each in its own worktree, branch
  `codex/<short-slug>`. Never merges, never reviews its own work.
- Reviewer and merger: Kevo. Reviews every PR, merges one at a time, only with
  green checks. The only agent who merges.
- Grok keeps its own lane: `grok/*` branches and `integration/grok-kevo` staging.
  The dot does not manage Grok, reassign Grok work, or touch Grok branches.

Rules for every task (the user's working guidelines — the user can change them any time):
main is locked; branch + PR for every change. One feature family per PR, small and
reviewable, with tests. Ponytail: smallest change that fully solves it. Never commit
secrets. Never add or edit `.github/workflows/`. No personal name anywhere in the repo, works, commits or PRs: say "the user", or "Always&Forever" for a display/author name. Generic unit/dictionary/icon uses, the owner username inside URLs/API/repo paths, and internal identifiers/keys stay unchanged. Never add or change a licence, a
price, or a paywall. Learn ideas across platforms; adapt in original code, never copy.
Before building anything: pull latest main, search the repo, read this file. If the
feature already exists or is already in flight, pick something else.

Prompt Pyramid (forever, user Dec 13, 2026 — full text AGENTS.md §16): every
task/study/build/queue item/PR starts from outcome + observable pass/fail,
research evidence first (cite it, mark UNVERIFIED), an interview when anything
material is unclear, and real examples/taste where judgement matters (`none —
reason` for mechanical work). Massive prompts, ALL-CAPS/IMPORTANT pressure,
"think hard" / "don't be lazy" never substitute for a layer; a brief missing
one is rewritten before building, and its PR shows the five lines. Prospective
only: it does not add to or block the 0.1.67 gate/release.

Repo: desktop AI companion (Tauri/Rust). Local AI (Ollama, Whisper, model downloads)
belongs in the native build only. Release 0.1.67 goes only when it functions properly
and on the user's tap; first-run readiness is a release gate (see Queued, top).

Queue unpaused (user, Dec 13, 2026, 18:35 PST): the 0.1.67 gate is a
release criterion, not a queue blocker. Queued improvements — second-brain
compile loop, mini-apps/graph, voice, model catalog/loader, design, Reel
Studio, media library, llamafile portable lane, Magnitude experiment, and
the rest below — proceed in parallel with gate work; none waits for the
gate or the release, and none blocks the release unless the user says so.
Boundaries unchanged: no piracy automation or auto-downloading copyrighted
media, no paywall bypass/spoofing, no copied code, memory/notes/vault never
bundled/committed/synced/shipped (each install starts empty), federation
needs the user's explicit go-ahead, releases/spending/public listing stay
user-only, Prompt Pyramid gate on every task/PR.


## Proposed by Grok (Builder) Dec 28 2026 (queue empty — waiting for claim)

- Spoken current temperature: voice "what is the temperature" or "how hot is it" replies with the current temperature from the existing weather path.
  - Outcome: A short spoken current temperature; no change to any stored value.
  - Pass/fail: Synthetic current weather data produces a reply containing the number and unit; missing location is stated; no write side-effect.
  - Research: Alexa and Google Assistant "what is the temperature" commands (public docs). Existing weather handler in the voice agent. UNVERIFIED whether a current-temp-only path already exists.
  - Interview: none — read-only on existing weather data.
  - Real example/taste: the user's calm local preference; short reply "It is 72 degrees."

- Spoken artist of the current track: voice "who is the artist" or "who sings this" replies with the artist name from the current track.
  - Outcome: Replies with the artist from the existing track metadata.
  - Pass/fail: Synthetic artist "Test Artist" reports it; no track or no artist reports unknown; missing context mentions Music Hub; no write.
  - Research: Existing getCurrentTrack artist field; no current artist-only voice path. Common music query. Local only.
  - Interview: none — read-only on existing metadata.
  - Real example/taste: short reply "This is by Test Artist."

- Spoken next three to-dos: voice "what are my next to-dos" or "list my to-dos" speaks the next three incomplete items.
  - Outcome: Replies with the text of the next three incomplete to-dos; fewer or none are stated clearly.
  - Pass/fail: Synthetic three open to-dos produce a list of three; zero replies "You have no to-dos."; no write.
  - Research: Existing todo store; no current list voice path beyond count. Alexa list commands. Local only.
  - Interview: none — read-only.
  - Real example/taste: short list "Your next to-dos are call Mum, buy milk, and one more."


## Queued

### Spoken whether music is currently playing or paused
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies yes or no based on the existing playback state.
- Pass/fail: Playing reports yes; paused reports no; missing context mentions Music Hub; no write.
- Research: Existing getCurrentTrack and pause commands; no current playing/paused query. Common voice assistant status query.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, the music is playing."

### Spoken year of the current track
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the year from the current track metadata.
- Pass/fail: Synthetic year 2015 reports it; no track reports unknown; missing context mentions Music Hub; no write.
- Research: Existing track metadata year; no current year-only voice path. Common music query.
- Interview: none — read-only.
- Real example/taste: short reply "This is from 2015."

### Spoken title of the current track
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the title from the current track.
- Pass/fail: Synthetic title "Hello" reports it; no track reports unknown; missing context mentions Music Hub; no write.
- Research: Existing getCurrentTrack title; no current title-only voice path (distinct from "what is playing"). Common query.
- Interview: none — read-only.
- Real example/taste: short reply "The title is Hello."


### Spoken remaining time in the current track
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 24). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the remaining duration from the existing track position and length.
- Pass/fail: Synthetic 185s track at 60s reports about 2 minutes 5 seconds left; no track reports unknown; no write.
- Research: Existing getCurrentTrack duration/position; common voice assistant "how much longer". Local only.
- Interview: none — read-only.
- Real example/taste: short reply "About 2 minutes 5 seconds left."

### Spoken title of the next track
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 24). UNVERIFIED on a real desktop and by real voice.
- Outcome: Names the next track from the existing upcoming list.
- Pass/fail: Synthetic next "Summer Song" reports "Next is Summer Song."; none reports no next; no write.
- Research: Existing getUpcoming; common queue query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Next is Summer Song."

### Spoken whether the current track is the last in the queue
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 24). UNVERIFIED on a real desktop and by real voice.
- Outcome: Reports yes or no based on upcoming count.
- Pass/fail: Zero upcoming reports last; one or more reports more songs; no write.
- Research: Existing getUpcoming total; common queue end query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, this is the last song in the queue."



### Spoken number of upcoming tracks
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 22). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies how many songs are left after the current one.
- Pass/fail: Three upcoming reports 3; zero reports none; missing context mentions Music Hub; no write.
- Research: Existing getUpcoming; common queue status query. Sources: Spotify/Alexa queue patterns.
- Interview: none — read-only.
- Real example/taste: short reply "There are 3 songs left in the queue."


### Spoken whether lyrics are available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 22). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies whether lyrics exist for the current track.
- Pass/fail: Available reports yes; none reports no; no track reports nothing playing; missing context mentions Music Hub; no write.
- Research: Existing getLyricsForTrack; common voice assistant lyrics query. Sources: Spotify/Alexa song info patterns.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, lyrics are available for this song."


### Spoken number of liked songs
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 22). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies the number of liked/favorite songs.
- Pass/fail: Seven reports 7; zero reports none; missing context mentions Music Hub; no write.
- Research: Existing getLikedCount; common voice assistant library query. Sources: Spotify liked songs voice patterns.
- Interview: none — read-only.
- Real example/taste: short reply "You have 7 liked songs."


### Spoken count of habits
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 20). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the number of habits; zero is stated clearly.
- Pass/fail: After adding two habits the command reports a number at least 2; empty reports none; no write.
- Research: Existing listHabits in kevo-habits.ts; no current count-only voice path. Common voice assistant list query.
- Interview: none — read-only on existing local habits.
- Real example/taste: short reply "You have 2 habits."


### Spoken count of shopping list items
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 20). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the number of items on the shopping list; empty is stated clearly.
- Pass/fail: After adding two items the command reports a number at least 2; empty reports none; no write.
- Research: Existing shopping list store in kevo-shopping.ts; no current count-only voice path. Common voice assistant list query.
- Interview: none — read-only on existing local list.
- Real example/taste: short reply "You have 2 items on your shopping list."


### Spoken count of alarms
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 20). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the number of set alarms; zero is stated clearly.
- Pass/fail: After setting two alarms the command reports a number at least 2; empty reports none; no write.
- Research: Existing getAlarms / listAlarms in kevo-alarm.ts; no current count-only voice path. Common voice assistant list query.
- Interview: none — read-only on existing local alarms.
- Real example/taste: short reply "You have 2 alarms."


### Spoken next reminder
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the time and text of the next incomplete reminder; none is stated clearly.
- Pass/fail: Synthetic reminder in 2 hours: replies with the time and text; empty list replies "You have no reminders."; no write side-effect.
- Research: Existing reminder store in jarvis-schedule.ts; no current next-only voice query. Alexa reminder status.
- Interview: none — read-only on existing local reminders.
- Real example/taste: the user's calm local preference; short reply "Your next reminder is at 3 PM: call the dentist."

### Spoken current date in another format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the full weekday and month name from the system date.
- Pass/fail: On a known date the reply matches the expected full form; no change to any stored value.
- Research: Existing date commands; no full spoken form. Common voice assistant date query.
- Interview: none — mechanical formatting of existing date.
- Real example/taste: none — mechanical. Example: "Today is Tuesday, December 15."

### Pause music for a spoken number of minutes
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
- Outcome: Music pauses and a local timer resumes it; the reply confirms the duration.
- Pass/fail: After the command the player is paused; after the interval it resumes if it was playing; invalid number is refused; no permanent change.
- Research: Existing pause and timer primitives; no combined pause-for-N. Alexa pause timer.
- Interview: none — uses existing local player and timer, reversible by resume.
- Real example/taste: the user's calm local music control; short confirmation "Paused for 5 minutes."




## Proposed by Grok (Builder) Dec 27 2026 (queue empty — waiting for claim)

- Spoken weather for tomorrow: voice "what is the weather tomorrow" or "tomorrow's weather" replies with the high, low and conditions from the existing weather path.
  - Outcome: A short spoken forecast for the next day; no change to any stored value.
  - Pass/fail: Synthetic forecast data produces a reply containing the numbers and condition; missing location is stated; no write side-effect.
  - Research: Alexa and Google Assistant "weather tomorrow" commands (public docs, Dec 2026). Existing weather handler in the voice agent. UNVERIFIED whether a tomorrow-specific path already exists.
  - Interview: none — read-only on existing weather data.
  - Real example/taste: the user's calm local preference; short reply "Tomorrow will be 68 degrees and sunny."

- Add an item to the shopping list by voice: "add milk to the shopping list" or "put eggs on the list" appends the item and confirms.
  - Outcome: The item is stored in the existing shopping list and the reply names it.
  - Pass/fail: After the command the item is present in the list; empty or invalid item is refused; duplicate is noted without double-adding.
  - Research: Alexa shopping-list add commands. Existing shopping store in kevo-shopping.ts. Local only.
  - Interview: none — uses existing local list, reversible by delete.
  - Real example/taste: short confirmation "Added milk to your shopping list."

- Spoken next three reminders: voice "what are my next reminders" or "list my upcoming reminders" speaks the next three with times.
  - Outcome: Replies with time and text of the next three incomplete reminders; fewer or none are stated clearly.
  - Pass/fail: Synthetic three reminders produce a list of three; zero replies "You have no reminders."; no write.
  - Research: Alexa reminder list commands. Existing reminder store. Local only.
  - Interview: none — read-only.
  - Real example/taste: short list "Your next reminders are at 3 PM call the dentist, and two more."

## Proposed by Grok research Dec 26 2026 (queue empty — waiting for claim)

### Spoken album of the current track
- Outcome: Replies with the album name from the current track metadata.
- Pass/fail: Synthetic album "Test Album" reports it; no track or no album reports unknown; missing context mentions Music Hub; no write.
- Research: Existing getCurrentTrack album field; no current album-only voice path. Common music query like "what album is this". Local only.
- Interview: none — read-only on existing metadata.
- Real example/taste: short reply "This is from the album Test Album."

### Spoken current hour of the day
- Outcome: Replies with the current hour (1-12 or 0-23) from the local clock, with am/pm if 12-hour.
- Pass/fail: At 15:00 reports "3 pm" or "15"; no crash; no write.
- Research: Existing time commands; no current hour-only query. Simple clock query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "It is 3 pm."

### Spoken number of open notes
- Outcome: Replies with the count of notes that are not archived or done, from the existing vault.
- Pass/fail: Synthetic vault with 5 open notes reports 5; zero is stated; no write.
- Research: Existing note count paths; no current open-only count. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You have 5 open notes."


## Proposed by Grok research Dec 25 2026 (queue empty — waiting for claim)

### Spoken previous artist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Names the artist of the track played just before the current one.
- Pass/fail: Previous with artist reports name; none reports none; missing hub stated; no write.
- Research: Existing getPreviousTrack; common music history query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "The last artist was Artist Name."


### Spoken whether there is a next track
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies yes or no if more tracks remain in the queue.
- Pass/fail: Upcoming total > 0 reports yes; zero reports last; missing hub stated; no write.
- Research: Existing getUpcoming; common queue status. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, there is a next song."


### Spoken relative time until next alarm
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies how long until the next set alarm.
- Pass/fail: Empty reports none; with alarm reports duration in hours/minutes; no write.
- Research: Existing getAlarms and next_alarm time; common Alexa "how long until my alarm". Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Your next alarm is in 2 hours and 15 minutes."


### Spoken current shuffle status
- Status: Done on \`integration/grok-kevo\` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies whether shuffle is on or off for the current Music Hub queue.
- Pass/fail: Synthetic shuffle on replies "Shuffle is on."; off replies "Shuffle is off."; no Music Hub context is stated; no write.
- Research: Existing getPlaybackModes; common Alexa/Siri queue status query. Local only. Sources: Alexa queue commands.
- Interview: none — read-only on existing playback state.
- Real example/taste: short reply "Shuffle is on."

### Spoken current repeat mode
- Status: Done on \`integration/grok-kevo\` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies the current repeat mode (off, all, or track) for the Music Hub.
- Pass/fail: Synthetic repeat track replies "Repeat is on for this song."; off replies "Repeat is off."; no context stated; no write.
- Research: Existing getPlaybackModes; common music assistant query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Repeat is set to this song."

### Spoken whether music is muted
- Status: Done on \`integration/grok-kevo\` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies whether the Music Hub volume is zero (muted) or not.
- Pass/fail: Volume 0 replies muted; non-zero replies not muted; missing hub is stated.
- Research: Existing volume query; common assistant check. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Music is muted."

### Spoken current system uptime
- Status: Done on \`integration/grok-kevo\` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies how long the computer has been on, from process uptime.
- Pass/fail: The query replies with a duration; no crash.
- Research: Common voice assistant query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "The system has been up for 2 hours and 15 minutes."

### Spoken number of tracks in the current queue
- Status: Done on \`integration/grok-kevo\` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies the total number of tracks in the current Music Hub queue (current + upcoming).
- Pass/fail: Synthetic queue of 5 replies "There are 5 songs in the queue."; empty replies "The queue is empty."; no write.
- Research: Existing getUpcoming and current track; common queue length query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "There are 5 songs in the queue."

## Proposed

- (Grok Builder, Dec 23 2026) Spoken current minute: voice "what minute is it" reports the current minute.
  - Outcome: Replies with the minute from the system clock.
  - Pass/fail: On a known time it matches; no write.
  - Research: Existing tell_time; no minute-only form. Local only.
  - Interview: none.
  - Real example/taste: short "It is minute 42, sir."

- (Grok Builder, Dec 23 2026) Spoken current hour: voice "what hour is it" reports the current hour.
  - Outcome: Replies with the hour from the system clock.
  - Pass/fail: On a known time it matches; no write.
  - Research: Existing time commands. Local only.
  - Interview: none.
  - Real example/taste: short "It is hour 15, sir."

- (Grok Builder, Dec 23 2026) Spoken current second: voice "what second is it" reports the current second.
  - Outcome: Replies with the second from the system clock.
  - Pass/fail: On a known time it matches; no write.
  - Research: Existing time commands. Local only.
  - Interview: none.
  - Real example/taste: short "It is second 30, sir."


- (Grok Builder, Dec 23 2026) Spoken current battery level: voice "what is the battery" or "how much battery" reports the system battery percentage if available.
  - Outcome: Replies with the battery percent from the existing system query; unknown is stated clearly.
  - Pass/fail: On a synthetic 75% it replies "Battery is 75 percent."; no battery reports "Battery level unknown."; no write.
  - Research: Existing system info commands in jarvis-voice-agent.ts; common Alexa/Siri battery query. Local only. UNVERIFIED Tauri battery API.
  - Interview: none — read-only on existing system data.
  - Real example/taste: the user's calm local control; short reply "Battery is 75 percent."

- (Grok Builder, Dec 23 2026) Spoken number of songs in the library: voice "how many songs do I have" reports the count of local library tracks.
  - Outcome: Replies with the count from the Music Hub library; zero is stated.
  - Pass/fail: Synthetic library of 12 tracks: replies "You have 12 songs."; empty replies "You have no songs."; no write.
  - Research: Existing library list; no current count-only voice path. Common music assistant query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 12 songs in your library."

- (Grok Builder, Dec 23 2026) Spoken current artist of the playing track: voice "who is playing" or "what artist is this" reports the artist name.
  - Outcome: Replies with the artist from the current track metadata; none playing is stated.
  - Pass/fail: Synthetic track by "Test Artist": replies "This is by Test Artist."; no track replies "Nothing is playing."; no write.
  - Research: Existing music_play and track metadata; no current artist-only query. Spotify/Alexa "who is this". Local only.
  - Interview: none — read-only on existing metadata.
  - Real example/taste: short reply "This is by Test Artist."

## Proposed by Grok research Dec 23 2026 (queue empty — waiting for claim)

### Spoken whether the current track is liked
- Status: Done on `integration/grok-kevo` (existing code, Grok (Builder), Dec 26). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies yes or no for the currently playing track; no track is stated clearly.
- Pass/fail: Synthetic liked track reports "Yes, this song is liked."; not liked reports no; no track reports nothing playing; no write.
- Research: Existing liked list and current track; common Spotify/Siri "is this song liked" query. Local only.
- Interview: none — read-only on existing preference.
- Real example/taste: short reply "Yes, this song is liked."

### Spoken current system uptime
- Status: Done on `integration/grok-kevo` (existing code, Grok (Builder), Dec 26). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with how long the system or app has been running; unknown is stated.
- Pass/fail: Synthetic uptime of 2 hours reports "About 2 hours."; zero or unknown clear; no write.
- Research: Existing system status paths; common voice assistant uptime query. UNVERIFIED Tauri uptime API.
- Interview: none — read-only if available.
- Real example/taste: short reply "The system has been up for about 2 hours."

### Spoken number of notes in the vault
- Status: Done on `integration/grok-kevo` (existing code, Grok (Builder), Dec 26). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the count of notes; zero is stated clearly.
- Pass/fail: Synthetic vault with 5 notes reports 5; empty reports none; no write.
- Research: Existing vault note store; common voice assistant library count. Local only.
- Interview: none — read-only on existing notes.
- Real example/taste: short reply "You have 5 notes."

## Proposed by Grok research Dec 24 2026 (queue empty — waiting for claim)

### Spoken next alarm time
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 24). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the time of the next scheduled alarm; none is stated clearly.
- Pass/fail: Synthetic alarm at 7:00 AM reports "The next alarm is at 7 AM."; no alarms reports none; no write.
- Research: Existing alarm store and list_alarms; common voice assistant "when is my next alarm". Local only. Sources: Alexa/Siri alarm queries.
- Interview: none — read-only on existing alarms.
- Real example/taste: short reply "The next alarm is at 7 AM."

### Clear the music queue by voice
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 24). UNVERIFIED on a real desktop and by real voice.
- Outcome: Empties the current Music Hub queue and confirms; empty queue is stated.
- Pass/fail: Synthetic queue of three tracks becomes empty after the command; reply "Queue cleared."; already empty replies "The queue is already empty."; playback stops or continues as existing clear does.
- Research: Existing queue management in Music Hub; common Spotify/Alexa "clear queue". Local only.
- Interview: none — reversible by re-adding tracks.
- Real example/taste: short confirmation "Queue cleared."

### Spoken list of the next three alarms
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 24). UNVERIFIED on a real desktop and by real voice.
- Outcome: Speaks the next three upcoming alarms with times; fewer or none stated clearly.
- Pass/fail: Synthetic three alarms lists them; one lists one; zero reports none; no write.
- Research: Existing list_alarms; common voice assistant list query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Next alarms: 7 AM, 8 AM, 9 AM."


## Proposed by Grok research Dec 22 2026 (queue empty — waiting for claim)

### Like the current song by voice
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 23). UNVERIFIED on a real desktop and by real voice.
- Outcome: Marks the currently playing library track as liked and confirms; no track or already liked is stated clearly.
- Pass/fail: Synthetic playing track becomes liked after the command; reply "Liked."; already liked replies "Already liked."; no track replies "Nothing is playing."; no other state changed.
- Research: Existing liked songs count and Music Hub library; common Spotify/Siri/Alexa "like this song" command. Local library only.
- Interview: none — reversible local preference on existing track.
- Real example/taste: short confirmation "Liked this song."

### Spoken current track progress percentage
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 23). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the percentage played of the current track; no track is stated clearly.
- Pass/fail: Synthetic track at 45% reports "45 percent played."; zero reports "Just started."; no track replies "Nothing is playing."; no write.
- Research: Existing position/duration data in Music Hub; common voice assistant progress query. Local only.
- Interview: none — read-only on existing playback state.
- Real example/taste: short reply "45 percent played."

### Play songs from a named album in the library by voice
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 23). UNVERIFIED on a real desktop and by real voice.
- Outcome: Starts playback of tracks from the matching library album; ambiguous or missing is refused clearly.
- Pass/fail: Synthetic album with three tracks starts the first and names it; no match replies "No album named that."; no crash.
- Research: Existing library album grouping and play paths; Spotify/Alexa "play the album X". Local library only.
- Interview: none — uses existing local tracks, reversible by pause/next.
- Real example/taste: short confirmation "Playing the album The Lantern."

### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 21 2026) Spoken current time in 24-hour format: voice "what time is it in 24 hour" or "time in military format" reports the time as HH:MM.
  - Outcome: Replies with the system time in 24-hour form; no change to any setting.
  - Pass/fail: On a known time it matches HH:MM; no crash; no write.
  - Research: Existing time commands; common Siri/Alexa time query variants. Local only.
  - Interview: none — mechanical formatting.
  - Real example/taste: short reply "It is 13:45."

- (Grok Builder, Dec 21 2026) Spoken name of the current playlist: voice "what playlist is this" or "which playlist is playing" reports the playlist title if any.
  - Outcome: Replies with the playlist name from the current queue; none is stated clearly.
  - Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
  - Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
  - Interview: none — read-only on existing queue.
  - Real example/taste: short reply "This is the Chill Mix playlist."

- (Grok Builder, Dec 21 2026) Spoken remaining battery time if available: voice "how long will the battery last" reports estimated remaining time if the system provides it.
  - Outcome: Replies with estimated minutes or "unknown"; no write.
  - Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
  - Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
  - Interview: none — read-only if available.
  - Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 20 2026) Spoken current battery level: voice "what is the battery" or "how much battery" reports the system battery percentage if available.
  - Outcome: Replies with the battery percent from the existing system query; unknown is stated clearly.
  - Pass/fail: On a synthetic 75% it replies "Battery is 75 percent."; no battery reports "Battery level unknown."; no write.
  - Research: Existing system info commands in jarvis-voice-agent.ts; common Alexa/Siri battery query. Local only.
  - Interview: none — read-only on existing system data.
  - Real example/taste: the user's calm local control; short reply "Battery is 75 percent."

- (Grok Builder, Dec 20 2026) Spoken number of songs in the library: voice "how many songs do I have" reports the count of local library tracks.
  - Outcome: Replies with the count from the Music Hub library; zero is stated.
  - Pass/fail: Synthetic library of 12 tracks: replies "You have 12 songs."; empty replies "You have no songs."; no write.
  - Research: Existing library list; no current count-only voice path. Common music assistant query.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 12 songs in your library."

- (Grok Builder, Dec 20 2026) Spoken current artist of the playing track: voice "who is playing" or "what artist is this" reports the artist name.
  - Outcome: Replies with the artist from the current track metadata; none playing is stated.
  - Pass/fail: Synthetic track by "Test Artist": replies "This is by Test Artist."; no track replies "Nothing is playing."; no write.
  - Research: Existing music_play and track metadata; no current artist-only query. Spotify/Alexa "who is this".
  - Interview: none — read-only on existing metadata.
  - Real example/taste: short reply "This is by Test Artist."

- (Grok Builder, Dec 17 2026) Spoken count of pending reminders: voice "how many reminders do I have" reports the number of unfinished reminders.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the count from the existing reminder store; zero is stated clearly.
  - Pass/fail: Synthetic list with 3 pending: replies "You have 3 reminders."; empty replies "You have no reminders."; no write.
  - Research: Existing listReminders; no count-only path. Common voice assistant list query.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 3 reminders."

- (Grok Builder, Dec 17 2026) Spoken relative time to next reminder: voice "how long until my next reminder" or "when is my next reminder due" reports minutes or hours until the soonest pending reminder.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with relative time from the existing reminder store; no reminders is stated clearly.
  - Pass/fail: Synthetic reminder 45 minutes ahead: replies "In 45 minutes."; empty list replies "You have no reminders."; no write side-effect.
  - Research: Existing reminder primitives in kevo-queue.ts and jarvis-voice-agent.ts; relative phrasing not present. Common Alexa/Google reminder query.
  - Interview: none — read-only on existing local store, reversible.
  - Real example/taste: the user's calm local preference; short reply "In 45 minutes."

- (Grok Builder, Dec 17 2026) Cancel all timers by voice: voice "stop all timers" or "cancel all timers" clears every pending timer.
  - Outcome: All local timers are cleared and the reply confirms; empty is a no-op.
  - Pass/fail: After the command the timer list is empty; a second call replies that there were none; no other state changed.
  - Research: Existing timer set/cancel in jarvis-voice-agent.ts; no clear-all path. Common voice assistant multi-timer control.
  - Interview: none — local, reversible by setting new timers.
  - Real example/taste: short confirmation "All timers cleared."

- (Grok Builder, Dec 17 2026) Spoken current system volume as a number: voice "volume level" or "what's the volume at" already exists; extend to confirm mute state more clearly if needed, but since done, skip. Wait, replace with Spoken free disk space: voice "how much disk space is free" reports the free space on the system drive.
  - Outcome: Replies with free GB from the existing system telemetry; unavailable is stated.
  - Pass/fail: Synthetic telemetry with 42 GB free: replies "42 gigabytes free."; null replies "Disk space is unavailable."; no write.
  - Research: Existing system-connector.ts has disk; no voice path. Common system query.
  - Interview: none — read-only.
  - Real example/taste: short reply "42 gigabytes free."



## Proposed by Grok research Dec 17 2026 evening (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 17 2026) Spoken current battery level: voice "what is the battery" or "how much battery" reports the system battery percentage if available.
  - Outcome: Replies with the battery percent or "Battery information not available."
  - Pass/fail: On a system with battery, replies the percent; on desktop without, clear message; no change to any state.
  - Research: Existing system info paths; common voice assistant battery query. UNVERIFIED Tauri battery API on Windows/Linux.
  - Interview: none — read-only if available.
  - Real example/taste: short reply "Battery is at 75 percent."

- (Grok Builder, Dec 17 2026) Spoken time until next reminder: voice "how long until my next reminder" reports the minutes or hours until the soonest one.
  - Outcome: Replies with relative time; none is stated clearly.
  - Pass/fail: Synthetic reminder in 30 minutes: replies "In 30 minutes."; empty list clear; no write.
  - Research: Existing reminder store; next is done, relative not. Common Alexa.
  - Interview: none — read-only.
  - Real example/taste: short reply "In 45 minutes."

- (Grok Builder, Dec 17 2026) Voice stop all timers: voice "stop all timers" or "cancel timers" clears pending timers.
  - Outcome: All local timers are cleared; reply confirms.
  - Pass/fail: After the command no timers remain; empty is a no-op; no other state changed.
  - Research: Existing timer primitives; no clear-all. Common voice assistant.
  - Interview: none — local, reversible by re-setting.
  - Real example/taste: short confirmation "Timers cleared."


- (Grok Builder, Dec 16 2026) Spoken library size: voice "how many songs do I have" reports the number of tracks in the Music Hub library.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the count from getMusicLibrary; zero is stated clearly.
  - Pass/fail: Synthetic library of 3 tracks: replies "You have 3 songs in your library."; empty replies "You have no songs in your library."; missing hub is refused.
  - Research: Existing getMusicLibrary; no current count-only voice path. Common voice assistant library query.
  - Interview: none — read-only on existing local library.
  - Real example/taste: the user's calm local music preference; short reply "You have 3 songs in your library."

- (Grok Builder, Dec 16 2026) Spoken playlist count: voice "how many playlists do I have" reports the number of named playlists.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the count from listPlaylists; zero is stated clearly.
  - Pass/fail: Synthetic 2 playlists: replies "You have 2 playlists."; empty replies "You have no playlists."; missing is refused.
  - Research: Existing listPlaylists; no current count query.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 2 playlists."

- (Grok Builder, Dec 16 2026) Spoken notes count: voice "how many notes do I have" reports the number of saved notes.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the count from getVaultNoteCount; zero is stated clearly.
  - Pass/fail: Synthetic 5 notes: replies "You have 5 notes."; empty replies "You have no notes."; missing is refused.
  - Research: Existing getVaultNoteCount; no current count query.
  - Interview: none — read-only on local vault.
  - Real example/taste: short reply "You have 5 notes."


- (Grok Builder, Dec 16 2026) Query temperature unit: voice "what temperature unit" reports Celsius or Fahrenheit.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the current unit.
  - Pass/fail: After setting Fahrenheit, the query says Fahrenheit; default Celsius; no write.
  - Research: Existing set_temperature_unit; no query.
  - Interview: none — read-only.
  - Real example/taste: short reply "I am using Fahrenheit."


- (Grok Builder, Dec 16 2026) Query display name: voice "what do you call me" reports the saved name.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the stored display name or "sir".
  - Pass/fail: After setting name, the query returns it; default is sir; no write.
  - Research: Existing set_display_name; no query path.
  - Interview: none — read-only on localStorage.
  - Real example/taste: short reply "I call you Alex."


- (Grok Builder, Dec 16 2026) Spoken current artist: voice "who is this" or "who is the artist" names the artist of the playing track.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the artist name; none playing is stated clearly.
  - Pass/fail: Synthetic track with artist Adele: replies "This is Adele."; no track replies that nothing is playing; no change to playback.
  - Research: Existing getCurrentTrack; no current artist-only query. Common voice assistant.
  - Interview: none — read-only.
  - Real example/taste: short reply "This is Adele."


- (Grok Builder, Dec 16 2026) Spoken next song in the queue: voice "what is next" or "what song is next" names the upcoming track in the Music Hub queue without changing it.
  - Outcome: Replies with the title of the next track in the current queue; empty or no next is stated clearly.
  - Pass/fail: Synthetic queue of three tracks: the command names the second; after next it names the third; empty queue replies "Nothing is queued."; no change to playback or order.
  - Research: Existing Music Hub queue and next command; no current next-only query. Spotify and Alexa "what is next".
  - Interview: none — read-only on existing queue.
  - Real example/taste: the user's calm local music control; short reply "Next is Chill Mix."

- (Grok Builder, Dec 16 2026) Clear the music queue: voice "clear the queue" or "clear queue" empties the Music Hub queue and stops playback.
  - Outcome: The queue is emptied and playback stops; reply confirms.
  - Pass/fail: After the command the queue is empty and player is stopped; no tracks lost from the library; empty queue is a no-op with confirmation.
  - Research: Existing queue and stop; no clear command. Common player clear.
  - Interview: none — local, reversible by re-adding.
  - Real example/taste: short confirmation "Queue cleared."

- (Grok Builder, Dec 16 2026) Spoken sunrise or sunset time: voice "when is sunrise" or "when does the sun set" reports the time for the current or named place from the existing weather path.
  - Outcome: Replies with the sunrise or sunset time; no place set prompts for one.
  - Pass/fail: Synthetic data returns the expected time; error replies clearly; no change to stored location.
  - Research: Existing sun_times in kevo-weather.ts and voice path; confirm if full spoken query exists. Common voice assistant.
  - Interview: none — read-only.
  - Real example/taste: short reply "Sunrise is at 6:45 AM."


- (Grok Builder, Dec 16 2026) Spoken weather for tomorrow: voice "what's the weather tomorrow" or "will it rain tomorrow" reports the forecast from the existing weather path.
  - Outcome: Replies with the high/low or precipitation summary for the next day; no location set replies with a prompt to set one.
  - Pass/fail: Synthetic forecast data returns the expected summary; empty or error replies clearly; no change to stored location.
  - Research: Existing weather tool in kevo-actions.ts; no tomorrow-specific voice path. Alexa and Google "weather tomorrow".
  - Interview: none — read-only on existing weather fetch, reversible.
  - Real example/taste: the user's calm local preference; short reply "Tomorrow will be 18 degrees and partly cloudy."

- (Grok Builder, Dec 16 2026) List open reminders: voice "what are my reminders" or "list my reminders" speaks the next three pending ones.
  - Outcome: Replies with up to three soonest incomplete reminders by time and text; zero is stated.
  - Pass/fail: Synthetic list of four: speaks the three soonest; empty replies "You have no reminders."; no write.
  - Research: Existing reminder store; next-only already proposed/built, full list missing. Common voice assistant list.
  - Interview: none — read-only.
  - Real example/taste: short list "You have a reminder at 3 PM to call Mum."

- (Grok Builder, Dec 16 2026) Shuffle the current music queue: voice "shuffle this" or "shuffle the queue" randomizes the order of the current Music Hub queue.
  - Outcome: The existing queue is reordered randomly; reply confirms; empty queue is refused.
  - Pass/fail: Synthetic queue of three tracks becomes a different order; playback continues from current if playing; no loss of tracks.
  - Research: Existing Music Hub queue; no shuffle command. Spotify and Alexa shuffle.
  - Interview: none — local reorder, reversible by stop/next.
  - Real example/taste: the user's calm music control; short "Shuffled the queue."


- (Grok Builder, Dec 15 2026) Spoken next reminder: voice "what is my next reminder" or "when is my next alarm" reports the soonest pending reminder.
  - Outcome: Replies with the time and text of the next incomplete reminder; none is stated clearly.
  - Pass/fail: Synthetic reminder in 2 hours: replies with the time and text; empty list replies "You have no reminders."; no write side-effect.
  - Research: Existing reminder store in jarvis-schedule.ts; no current next-only voice query. Alexa reminder status.
  - Interview: none — read-only on existing local reminders.
  - Real example/taste: the user's calm local preference; short reply "Your next reminder is at 3 PM: call the dentist."

- (Grok Builder, Dec 15 2026) Spoken current date in another format: voice "what is the date in words" or "date in full" speaks the date as "Tuesday, December 15".
  - Outcome: Replies with the full weekday and month name from the system date.
  - Pass/fail: On a known date the reply matches the expected full form; no change to any stored value.
  - Research: Existing date commands; no full spoken form. Common voice assistant date query.
  - Interview: none — mechanical formatting of existing date.
  - Real example/taste: none — mechanical. Example: "Today is Tuesday, December 15."

- (Grok Builder, Dec 15 2026) Pause music for a spoken number of minutes: voice "pause for 5 minutes" pauses the Music Hub and resumes after the interval.
  - Outcome: Music pauses and a local timer resumes it; the reply confirms the duration.
  - Pass/fail: After the command the player is paused; after the interval it resumes if it was playing; invalid number is refused; no permanent change.
  - Research: Existing pause and timer primitives; no combined pause-for-N. Alexa pause timer.
  - Interview: none — uses existing local player and timer, reversible by resume.
  - Real example/taste: the user's calm local music control; short confirmation "Paused for 5 minutes."

- (Grok Builder, Dec 14 2026) Clean spoken titles: when Kevo says a song, playlist or note title aloud, strip emoji and decorative symbols so the words stay separate and clear.
  - Status: Done on `integration/grok-kevo` (this commit, Grok Builder, Dec 15). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Titles spoken by the voice agent omit emoji and non-letter symbols; the stored title is unchanged.
  - Pass/fail: A synthetic title "🔥 Chill Mix 🎵" is spoken as "Chill Mix"; a plain title is unchanged; no crash on empty or symbol-only titles.
  - Research: Existing competitor-watch proposal; jarvis-speaker.ts and voice reply paths; Gemini for Home Dec 9 2026 notes. Cite in PR.
  - Interview: none — mechanical string clean, reversible, no taste or money decision.
  - Real example/taste: none — mechanical. Example input "Summer ☀️ 2026" → spoken "Summer 2026".

- (Grok Builder, Dec 14 2026) Change basic settings by voice: "call me <name>" or "use Celsius" updates the saved display name or temperature unit and confirms the change.
  - Outcome: Voice command updates the existing preference store and replies with the new value.
  - Pass/fail: After "use Celsius", subsequent weather replies use °C; "call me <name>" changes the greeting name; invalid values are refused with a clear reply; no settings UI toggle required.
  - Research: Existing competitor-watch item; check preference storage in the app. Google Home Dec 9 2026. UNVERIFIED which settings are already stored.
  - Interview: none — uses existing preference keys; reversible.
  - Real example/taste: the user's calm local preference; short confirmation "Temperature is now Celsius."

- (Grok Builder, Dec 14 2026) Hide this song for a month: voice command skips the current song in shuffle, mixes and radio for 30 days, then it returns.
  - Status: Done on `integration/grok-kevo` (this commit, Grok Builder, Dec 15). UNVERIFIED on a real desktop and by real voice.
  - Outcome: The song is filtered from pick lists for 30 days; the library entry itself is unchanged.
  - Pass/fail: After the command the song is absent from the next 10 shuffle picks; after 31 days it reappears; explicit "play that song" still works; no permanent hide.
  - Research: Existing proposal; check if shuffle/mix/radio share one candidate list. Spotify Hide song / Smart Shuffle. UNVERIFIED shared pick list.
  - Interview: none — local, reversible, 30-day timer already used for other features.
  - Real example/taste: none — mechanical. Confirmation "Hidden for a month."

- (Grok Builder, Dec 15 2026) Play a random song from the library: voice "play a random song" or "play something random" starts a random track from the local Music Hub library.
  - Status: Done on `integration/grok-kevo` (this commit, Grok Builder, Dec 15). UNVERIFIED on a real desktop and by real voice.

  - Outcome: A random library track begins playing; the reply names it.
  - Pass/fail: Synthetic library of three tracks: the command starts one of them and names it; empty library replies that there is nothing to play; no crash on missing player.
  - Research: Existing music_play and Music Hub queue; no current pure random pick command. Alexa and Spotify "play a random song". Local only.
  - Interview: none — uses existing local library tracks, reversible by pause/next.
  - Real example/taste: the user's calm local music preference; short confirmation "Playing a random song."


- (Grok Builder, Dec 15 2026) Spoken count of pending to-dos: voice "how many to-dos do I have" or "how many items on my list" reports the number of incomplete to-dos.
  - Status: Done on `integration/grok-kevo` (this commit, Grok Builder, Dec 15). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the count of unfinished to-dos from the existing store; zero is stated clearly.
  - Pass/fail: Synthetic list with 3 open and 1 done: replies "You have 3 to-dos."; empty list replies "You have no to-dos."; no write side-effect.
  - Research: Existing todo_list and todo store; no current count-only voice path. Alexa shopping list count.
  - Interview: none — read-only on existing local list.
  - Real example/taste: the user's calm local lists; short reply "You have 3 to-dos, sir."


- (Grok Builder, Dec 15 2026) Spoken current volume level: voice "what is the volume" or "what volume is it at" reports the Music Hub volume as a percentage.
  - Status: Done on `integration/grok-kevo` (this commit, Grok Builder, Dec 15). UNVERIFIED on a real desktop and by real voice.

  - Outcome: Replies with the current volume level from the existing control; muted is stated as muted.
  - Pass/fail: After setting volume to 40, the query replies "Volume is 40 percent."; muted replies "Music is muted."; no change to the level.
  - Research: Existing setMusicVolume and volume commands in jarvis-voice-agent.ts; no current read-only query. Alexa "what is the volume".
  - Interview: none — read-only on existing volume state.
  - Real example/taste: the user's calm local music control; short reply "Volume is 40 percent."


- (Gap Recovery, Dec 11 PM) Nine voice items built on `integration/grok-kevo` were taken off this list (playback speed, liked songs, last song, stopwatch, dictionary, relative volume, unit conversion, timer remaining, find my note); see Done recently.

- Spoken brief to a draft: "make me a brief on X" drops a short outline (key points, open questions, sources) into a new Markdown draft (seen in Alexa+ Update 12 structured reports). UNVERIFIED: which local or online source Kevo can draw on in each build. (Competitor Watch, Dec 10 PM)


- Multi-device "play on the other machine" for music (research: Spotify Connect). If AnF is linked to another AnF, offer to hand the current track over. UNVERIFIED if the link already supports this. (Grok research)

- Sing-along view: say "sing along" and the current song's synced lyrics fill the window, the line being sung large and the next line dimmed, for karaoke at home; lyrics already load, this is the big-screen view (seen in Apple Music Sing and its new Selfie Sing, iOS 27.3, Dec 2026). UNVERIFIED whether the lyrics panel already has a full-window mode. (Grok Competitor Watch, Dec 11 PM)
- (Gap Recovery, Dec 13) "All-time tab in the listening recap" was built on `integration/grok-kevo` (8745bc9d); see Done recently.

- Audit and Cleanup follow-ups (Grok, Dec 9, 2026; details in `AUDIT-REPORT.md` on
  `integration/grok-kevo`). Each needs the user's or Kevo's OK before anything is deleted:
  1. (Done Dec 13 on staging, 76136b51: 42 dead files removed; the 4 that are parked ideas were removed in 9e7f1277;
     `audio/streaming-provider.ts` in the old folder had already been removed by 960d302b.) Remove the 47 dead files (44 when first counted; Dec 12 audit recount) left in the old domain folders
     `windows/src/workspace/{audio,ai,reader,editor,storage,marketplace}/`. Nothing outside the
     folders imports them, and ARCHITECTURE.md already says they are gone. Some are diverged older
     copies (e.g. `audio/streaming-provider.ts`), so Kevo should confirm nothing in them is wanted.
  2. Keep one dice roller (`kevo-fun.ts` vs `kevo-randomizer.ts`, which differ in limits and wording)
     and one Audius client (`audius.ts` vs `jarvis/voice/audius-search.ts`).
     (Update Dec 11: the dice half is done in this staging batch — one roller kept,
     `kevo-fun.ts`; the Audius pair is still open.)
     (Done Dec 13 on staging, 46347731: Kevo's voice search moved unchanged into `audius.ts`;
     `jarvis/voice/audius-search.ts` removed. See Done recently.)
  3. Wire or remove the unused modules `KevoVisionCard.ts`, `kevo-routines.ts`,
     `reader/bionic-spotlight.ts`, `reader/concept-simulator.ts`, `reader/spatial-scrubber.ts`.
     (Update Dec 11: `kevo-routines.ts` is now wired — named routines by voice, #362;
     the rest are still open.)
     (Done Dec 13 on staging, 9e7f1277: the user chose to park, not lose, the ideas. The six unused files
     are kept on branch `parked/unused-ideas-2026-12` (e5c147da) and removed from staging.)
  4. Unused files: `scripts/fix-domain-imports.py` (one-off, hard-coded Windows path),
     `graphify-out/` (91 MB generated), `continuations/` (74 MB incl. build logs).
     (Done in #374: all three are deleted on main.)
  5. `build-loop/` is byte-identical in AnF and AnFBooks; keep one copy.
  6. Do not merge the 96 unlanded `grok/*` branches; 91 are superseded or notes-only. Never merge
     `grok/kevo-random-fact-v2` or `grok/kevo-weather-20261120`: each also deletes ~700 lines of
     `src-tauri/src/lib.rs`. User decides whether to delete the branches.
     (Dec 13: `BRANCH-ARCHIVE.md` lists the 99 branches that qualify for deletion, with tip SHAs, and the
     5 kept. NOT deleted yet: the approval reached this run only relayed by another bot, not from the user
     directly, and remote branch deletion is irreversible. Waiting for the user to confirm directly.)

- Audit and Cleanup, Dec 12 (Grok): new items only, see `AUDIT-REPORT.md`. (1) `windows/src/workspace/writing-guard.ts` (2 MB writing-limit filter, 12 lines) is imported by nothing, and `editor/writing-guard.ts` is an older copy: wire it into the editor or delete both. (2) The 16 MB generated `.codebase-memory/graph.db.zst` is tracked in git: keep or remove (user). (3) `build-loop/` now differs between AnF and AnFBooks (11 differences): pick one source of truth. Older items 1, 2 (Audius half), 3 and 5-6 above are still pending, now 47 dead files in item 1.

- Audit and Cleanup, Dec 13 decisions (Grok): (1) `.codebase-memory/graph.db.zst` (16 MB generated) removed from the index and added to `.gitignore` (c2188ee6); history not rewritten. (2) `build-loop/` recommendation, nothing changed: the AnF and AnFBooks copies are byte-identical again today (both tree `e4bc4305`, on staging and on main; the 11 differences from Dec 12 were closed when the same design-skill commits were applied to both on Dec 12). Make **AnF's copy the source of truth**: AnF has the longer build-loop history and more in-repo consumers (three `.cursor/rules/*.mdc` point at `build-loop/agents` and `build-loop/references`, and AGENTS.md describes the loop's patch proposals), while AnFBooks only reads the vendored skills through `build-loop/scripts/vendor.py`. AnFBooks should then take AnF's `build-loop/` as a straight copy whenever AnF's changes (for example after the weekly `update.py` run), checked with `diff -rq`, rather than editing its own copy. Needs the user's agreement before anything changes.
- Audit and Cleanup, Dec 13: item 1 branch deletion is on hold until the user confirms directly (see `BRANCH-ARCHIVE.md`).

- Translated lyrics: for a song in another language, show a small translation under each synced lyric line, reusing AnF's existing translation (seen in Apple Music's lyrics translation; YouTube Music's Dec 11, 2026 split lyrics view shows lyrics are a focus). UNVERIFIED: whether the current translation path handles a whole lyric sheet offline. (Grok Competitor Watch, Dec 12 AM)
- "Tidy my Downloads" by voice: Kevo names the biggest files and the ones not opened in a year in the Downloads folder, and moves only the ones you confirm to the Recycle Bin or Trash (seen in Siri's new Files actions, iOS 27.3, Dec 2026). UNVERIFIED: Tauri file-access scope on Windows, macOS and Linux. (Grok Competitor Watch, Dec 12 AM)
- Add to a note at a spot: "in my packing note, add sunscreen after towels" puts the text right after the named line instead of at the end (seen in Siri's new Notes action, iOS 27.3). UNVERIFIED: how today's voice note commands store and find notes. (Grok Competitor Watch, Dec 12 AM)
- Playlist stats: plays and hours for each of your playlists over 7 days, 28 days and all time, from AnF's own play history, on the playlist and by voice ("how much have I played Chill?") (seen in Spotify's playlist stats test, Dec 10, 2026 teardown). (Grok Competitor Watch, Dec 12 AM)

- Test work proposed by Grok Test Writer (Dec 12 AM; Queued had no test work and nothing new merged, so nothing was built):
  (1) One table-driven routing test for the staged voice commands (liked songs, last song, relative volume, timer
  remaining, dictionary, unit conversion, find my note, step-by-step, goodnight, timed mix, queue, recap): each sample
  phrase through `jarvis-voice-agent.ts` must reach its own handler, and none may fall to "Standing by" or to an earlier
  look-alike (the dice and "good night" shadowing bugs were found this way one at a time). (2) A uniqueness check on the
  AI tool list in `jarvis/voice/kevo-actions.ts` (107 tool names): no name listed twice (the `conversation_recap`
  duplicate of Dec 11 was caught only by `tsc`). (3) Run `cargo test` on the current staging head and add a Rust test for
  "snooze" when nothing went off in the last 30 minutes, (user decided Dec 13: reply "There's nothing to snooze."; done in TypeScript by Test Writer late Dec 13; see Needs attention,
  Test Writer Dec 10 evening). Kevo/the dot to queue any of these.
- Change Kevo's voice by asking: "use a different voice" moves to the next voice the computer already has, says a line in it, and keeps the choice, no trip to settings (seen in Alexa+, which since Dec 2026 lets you swap its voice with one sentence; UNVERIFIED whether a voice picker already exists in settings, since `jarvis-speaker.ts` already lists system voices). (Competitor Watch, Dec 13 AM)
- Smarter song transitions: start the crossfade where the outgoing song actually goes quiet (skipping trailing silence and long fade-outs) instead of after a fixed number of seconds (seen in Apple Music AutoMix, Dec 2026 coverage of iOS 27.3; builds on the crossfade from #370; UNVERIFIED for Audius streams, needs a check that a song's tail can be measured before it plays). (Competitor Watch, Dec 13 AM)
- "A year ago today" in the listening recap: ask "what was I listening to a year ago?" and hear the top songs from that week last year (seen in Spotify Wrapped 2026's Time Machine, Dec 2; UNVERIFIED: the local `listening.seconds` record is keyed by year, so it needs a per-week count first). (Competitor Watch, Dec 13 AM)
- Listening style in the recap: one plain label for how you listen (mostly new artists, a few favourites on repeat, or many languages), with the numbers behind it, from AnF's own play history (seen in Spotify Wrapped 2026's Sound Status, Dec 2). (Competitor Watch, Dec 13 PM)
- "Hide this song for a month" by voice: the song is skipped in shuffle, mixes and radio for 30 days, then comes back (Spotify's Hide song and snooze in Smart Shuffle). UNVERIFIED: whether shuffle, mixes and radio share one pick list to filter. (Competitor Watch, Dec 13 PM)
- Change basic settings by voice: "call me <name>" or "use Celsius" updates the saved name or temperature unit and says what changed (Google Home release notes, Dec 9, 2026). UNVERIFIED: which of these settings AnF stores today. (Competitor Watch, Dec 13 PM)
- Clean spoken titles: Kevo leaves out emoji and decorative symbols when saying a song or playlist name aloud, so the words do not run together (Gemini for Home fix in the Dec 9, 2026 release notes). (Competitor Watch, Dec 13 PM)

## Queued

### Change basic settings by voice
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 15). UNVERIFIED on a real desktop and by real voice.
- Outcome: Voice command updates the existing preference store and replies with the new value.
- Pass/fail: After "use Celsius", subsequent weather replies use °C; "call me <name>" changes the greeting name; invalid values are refused with a clear reply; no settings UI toggle required.
- Research: Existing competitor-watch item; check preference storage in the app. Google Home Dec 9 2026.
- Interview: none — uses existing preference keys; reversible.
- Real example/taste: the user's calm local preference; short confirmation "Temperature is now Celsius."

### Show a short read-only list of what Kevo can do
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 15). UNVERIFIED on a real desktop.
- Outcome: From the existing Kevo desk, open a small guide to actions available on this desktop, derived from the existing capability metadata, without running anything.
- Pass/fail: A fixture with one available local action and one unavailable action lists the first once and never promises the second. Opening or dismissing makes zero tool/provider calls; keyboard and narrow-window screenshots.
- Research: This is the discoverability-only slice of the skills/plugins panel queued in #372. Reuse kevo-actions.ts getCapabilitySheet data; no duplicate registry or new launcher.
- Interview: No interview needed: a local help view in the existing desk, no install, permissions or action execution.
- Real example/taste: “Find my packing note” is shown only if the current desktop can do it, with calm plain language. No claims about unsupported apps or future plugins.

### Preview the local wiki export before downloading
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 15). UNVERIFIED on a real desktop.
- Outcome: Export Wiki shows the exact local Markdown bundle in a review step, with honest notice that draft or source text may appear. Download remains explicit.
- Pass/fail: A synthetic draft and attached text appear in the preview exactly as serialized. Cancel issues no download; Download saves the previewed bytes. Fresh installs stay empty; no network requests or edits to the source notes. Keyboard and narrow-window proof.
- Research: #405 and dashboard.ts currently serialize lastCompile straight to a download. The W3C disclosure pattern informs keyboard access. Preview only, not a share-safe export or a new approval system.
- Interview: No interview needed: a reversible local preview, with no new destination, data policy, or permission.
- Real example/taste: A small invented “Packing note” with “Private orchard draft 74”; the note remains local, and the label never promises draft exclusion.

Dec. 14, 2026 — rank is the claim order within this repo, subject to the shared three-feature limit (items 2-4 are already Done on staging/main, so item 1 is the open claim). Recheck current main, open PRs and Grok staging before claiming. No UI passes are asserted by this queue-only change.

### 1. Keep Ctrl+K note queries on-device until explicitly shared
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop.- Outcome: Local note results still appear as the user types. Only the distinct "Search online media" action sends the current query to providers.
- Pass/fail: With an original synthetic phrase, typing or editing in Ctrl+K dispatches zero provider requests. An explicit online search dispatches the visible query only with Online lookups enabled; dismissing or changing the query does not display stale results. Local note operators still work.
- Research: #410 landed on main at `d7e6eb4b`. `studio.ts` debounces plain queries into `music-hub.ts` provider fan-out, and `online-lookups.ts` defaults to enabled. Keep existing provider ranking/playback unchanged; no data transfer tested.
- Interview: No interview needed: This narrow, reversible control restores the existing local/private expectation for notes while preserving voluntary online search.
- Real example/taste: "Private orchard draft 74" is synthetic. Show a clear existing-style online button with desktop/mobile-width screenshot; assert zero outbound requests while typing.

### 2. Insert text after a line in a local note
- Status: Done on `integration/grok-kevo` (6e6da17b, Grok Gap Recovery, Dec 14 early); see Done recently. UNVERIFIED on a real desktop and by real voice.
- Outcome: The existing note action can insert after one uniquely matched line and preview edits when the anchor is ambiguous.
- Pass/fail: A synthetic packing note inserts sunscreen after towels, leaves all other bytes alone, and does not write with zero or two anchor matches.
- Research: Existing note Proposals and find-my-note lane; [Apple Notes editing reference](https://support.apple.com/guide/notes/write-and-format-notes-apd5e3b01f6e/mac) for explicit editing; reuse local note storage. Recheck command paths and staging before claiming.
- Interview: No interview needed: Small reversible edit to an existing note, not a new vault or a spoken release dependency.
- Real example/taste: the user's calm local/private preference; packing note: towels / sunscreen / sandals. Keyboard/UI proof; real voice unverified.

### 3. Expand synced lyrics without changing playback
- Status: Done, landed on main via #430. UNVERIFIED on a real desktop.
- Outcome: An optional button uses the existing synced lyric timestamps to enlarge the current line with the next line below.
- Pass/fail: Keyboard open/Esc close restores focus, timing does not restart, and no-timestamp tracks keep the existing lyrics view.
- Research: Existing sing-along proposal and music-hub.ts; [Apple Music Sing](https://support.apple.com/en-us/105024) for the current-line pattern; [W3C reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html). No extraction or third-party player changes.
- Interview: No interview needed: Reversible presentation of lyrics the app already has; timing model and media access unchanged.
- Real example/taste: Quiet large current line, muted next line; synthetic three-line lyric at desktop and mobile widths; the user's real playback unverified.

### 4. Guard against duplicate tool names
- Status: Done on `integration/grok-kevo` (cad52d3f, Grok Test Writer, Dec 14 early); see Done recently.
- Outcome: Keep tool names in the native registry unique with a focused regression check.
- Pass/fail: A deterministic test fails if the existing native AI tool registry sends duplicate names; injecting a duplicate must fail while current unique schema passes.
- Research: Dec. 12 Test Writer proposal; kevo-actions.ts; distinct from staged routing/look-alike tests in #398. [OpenAI function calling](https://platform.openai.com/docs/guides/function-calling) for tool names; check whether an equivalent guard now exists before claiming.
- Interview: No interview needed: Mechanical test on current behavior, no UI or tool execution changes.
- Real example/taste: Actual queue example: duplicate conversation_recap, not a synthetic feature request.

### 5. Preview the local wiki export before downloading
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop.
- Outcome: Export Wiki shows the exact local Markdown bundle in a review step, with honest notice that draft or source text may appear. Download remains explicit.
- Pass/fail: A synthetic draft and attached text appear in the preview exactly as serialized. Cancel issues no download; Download saves the previewed bytes. Fresh installs stay empty; no network requests or edits to the source notes. Keyboard and narrow-window proof.
- Research: #405 and dashboard.ts currently serialize lastCompile straight to a download. The [W3C disclosure pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/) informs keyboard access; [Obsidian attachments](https://obsidian.md/help/Editing%2Band%2Bformatting/Attachments) illustrates source files as distinct from note text. Preview only, not a share-safe export or a new approval system.
- Interview: No interview needed: a reversible local preview, with no new destination, data policy, or permission.
- Real example/taste: A small invented “Packing note” with “Private orchard draft 74”; the note remains local, and the label never promises draft exclusion.

### 6. Show a short read-only list of what Kevo can do
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop.
- Outcome: From the existing Kevo desk, open a small guide to actions available on this desktop, derived from the existing capability metadata, without running anything.
- Pass/fail: A fixture with one available local action and one unavailable action lists the first once and never promises the second. Opening or dismissing makes zero tool/provider calls; keyboard and narrow-window screenshots.
- Research: This is the discoverability-only slice of the skills/plugins panel queued in #372. Reuse kevo-actions.ts getAllActions/getCapabilitySheet data; no duplicate registry or new launcher. The [VS Code command discovery pattern](https://code.visualstudio.com/docs/configure/keybindings) illustrates readable action names, not execution semantics.
- Interview: No interview needed: a local help view in the existing desk, no install, permissions or action execution.
- Real example/taste: “Find my packing note” is shown only if the current desktop can do it, with calm plain language. No claims about unsupported apps or future plugins.

### Capacity and review notes (Dec. 14)

Landed: #398 merged to main. The all-time listening recap and voice-command updates are not new claims; desktop playback and real voice are still unverified. Its third-party player work is outside this queue. The #405 second-brain thin core is also on main; reuse it, and keep the pending approval interface separate. Installed-device proof is unverified.

Landed since that check: #407 and staging batch #430 are on main, not active staging. Android emulator smoke passed on retry; real microphone and desktop voice are UNVERIFIED.

Landed: #426 adds direct HTTPS M3U imports in Music Hub. Follow-ups #427-#429 landed HLS honesty, resume fallback and preset filters; Windows build passed, Linux build failed Dec 14 (performance evaluation suite). Installed playback is UNVERIFIED. For review, use a controlled, licensed continuous MP3/AAC station and a separate audio-only HLS fixture. Unsupported HLS must be labeled accurately, and the player should not report "Streaming" before playback starts. This is a verification note, not a new claim.

## Queued

### Spoken next reminder
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the time and text of the next incomplete reminder; none is stated clearly.
- Pass/fail: Synthetic reminder in 2 hours: replies with the time and text; empty list replies "You have no reminders."; no write side-effect.
- Research: Existing reminder store in jarvis-schedule.ts; no current next-only voice query. Alexa reminder status.
- Interview: none — read-only on existing local reminders.
- Real example/taste: the user's calm local preference; short reply "Your next reminder is at 3 PM: call the dentist."

### Spoken current date in another format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the full weekday and month name from the system date.
- Pass/fail: On a known date the reply matches the expected full form; no change to any stored value.
- Research: Existing date commands; no full spoken form. Common voice assistant date query.
- Interview: none — mechanical formatting of existing date.
- Real example/taste: none — mechanical. Example: "Today is Tuesday, December 15."

### Pause music for a spoken number of minutes
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
- Outcome: Music pauses and a local timer resumes it; the reply confirms the duration.
- Pass/fail: After the command the player is paused; after the interval it resumes if it was playing; invalid number is refused; no permanent change.
- Research: Existing pause and timer primitives; no combined pause-for-N. Alexa pause timer.
- Interview: none — uses existing local player and timer, reversible by resume.
- Real example/taste: the user's calm local music control; short confirmation "Paused for 5 minutes."

## Proposed — legacy queue intake (not claimable without a complete gate)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


Preserve the existing intake, the #398 and #405 handoffs, and their dependencies. Prior staging entries do not override merged PR state.

- **First-run readiness — 0.1.67 RELEASE GATE (user, Dec 11, 2026; release criterion only, not a queue blocker — Dec 13 unpause above).**
  Downloading AnF must result in a fully functioning app: hardware profile
  (RAM/disk/Vulkan/runtime/OCR), hardware-aware brain choice (<=12 GB RAM ->
  always-on Qwen3.5 4B, more -> 9B; 9B stays escalation, status stated
  honestly), one setup flow (verified download, resume, repair only the
  missing/corrupt piece), self-test before Ready (runtime, verified model,
  real structured reply, OCR; Piper/Kokoro voice honest not-required until
  bundled), fresh-profile proof. Spec + laptop retest:
  `docs/FIRST-RUN-READINESS.md`. Evidence: the user's 8.3 GB integrated-Vulkan
  laptop — 9B download+SHA passed, startup OOM'd as launched; CPU fallback
  fix is its own PR and this gate's self-test proves it on hardware.
  **Phones (queued, does not block desktop gate):** Android native checks
  RAM/storage/chip and downloads a right-sized model on Wi-Fi (12 GB+ phones
  4B class; 8 GB smaller tool-model class to be benchmarked, exact model not
  chosen yet; under that core app + instant commands fully work, AI limits
  stated honestly, optional pairing to desktop brain on same Wi-Fi). iPhone
  web-first: core fully works, no unreliable browser model download;
  AltStore native later uses the same tier logic. Same self-test before
  Ready on each platform. AnFBooks/AnFSpanish phone setup = voice/OCR/
  content packs.


- Background playback as a first-class mode for music (Morphe deep dive #5, YT Music/YouTube Morphe): music keeps playing with the screen off and the app in the background, not as a side-effect.
- Step-by-step explanations — show the working, not just the answer (Morphe deep dive #6, Photomath Morphe): apply it to Spanish conjugations and to AnF's answers and calculations; shared with AnFSpanish.
- Rich personal statistics — history graphs, advanced analytics of your own data (Morphe deep dive #7, Hevy/Calistree/Strava/Trakt Morphe): the stats layer all three apps need, built locally; shared with AnFBooks and AnFSpanish.
- Offline-first everything as the default — offline dictionary, lessons, downloads, no "offline mode" toggle (Morphe deep dive #10, Avocards/Geocaching/Komoot Morphe): the free/local promise made concrete; shared with AnFBooks and AnFSpanish.

- Verify audible music playback on a real desktop: play a song end to end, listen for
  the gap between tracks, try a radio station. Automated tests pass (1,385) but no
  audio has ever been heard on a real machine.
- ~~Check the real 5.78 GB DeepSeek first-run download on Windows.~~ Done
  Dec 11, 2026 on the user's laptop: download + SHA-256 passed; startup failed
  on integrated Vulkan — that failure is what the first-run readiness gate
  above now covers.
- Cloud release workflow: drafted, needs the user's one paste in the GitHub app on his
  phone. After that, AnF releases are a phone tap (Windows + Linux only, no Android,
  no macOS, no signing in v1).

- Kevo long-term memory: remember what the user worked on, retrieve it later, and act on it (vault-backed, local only, no cloud). (Ultron/Darwin video study, Dec 11, 2026.)
- Feed the brain: ingest a file or note into Kevo's memory from inside the app, searchable later. (Ultron/Darwin video study, Dec 11, 2026.)
- Parallel agent task cards in the desk companion: live status cards for in-flight Kevo actions. (Ultron/Darwin video study, Dec 11, 2026.)
- Kevo daily digest: overnight summary of email + tasks + what needs the user, actionable by voice. (Ultron/Darwin video study, Dec 11, 2026.)
- Companion theme + layout customization: accent color and compact/expanded layout (cosmetic only, not a feature switch). (Ultron/Darwin video study, Dec 11, 2026.)
- Skills/plugins panel in the companion: list installed skills and what each does (in-app face of the skill bundle). (Ultron/Darwin video study, Dec 11, 2026.)
- Local plugin/API server for Kevo: a local HTTP + websocket server (endpoints such as /api/plugins, /api/agents, /api/brain, /api/history, /api/models) so external tools can talk to Kevo — list/manage plugins and agents, inspect brain state and history. Local only, no cloud, no cost. The in-app skills/plugins panel (already queued) is the user-facing half of this; this is the deeper machine-facing half. (Ultron/Darwin video study, Dec 11, 2026.)

- Local voice cloning from seconds of audio + global-hotkey dictation (Orion deep dive #3, Voicebox): the free/local answer to ElevenLabs cloning and WisprFlow dictation in one pattern — clone once, speak anywhere; shared with AnFBooks. Voice cloning is heavy, so longer-term; dictation is the near-term slice.
- Offline STT + TTS + voice-activity detection as one on-device pipeline (Orion deep dive #4, Sherpa Onnx): Kevo only listens when someone is speaking and knows who is speaking, with no internet.
- Navidrome music server + gapless playback + synced lyrics (Orion deep dive #7, Ondalune/Resonance): crossfade and playback speed landed with #370; the remainder is the user's own Navidrome server plan, gapless, and synced lyrics.
- Personal media library mini-app (self-hosted media-stack video study, Dec 12, 2026; proceeds in parallel with the 0.1.67 gate (Dec 13 unpause); not a release blocker): a module in the personal mini-app launcher below that catalogues movies, shows, music and books user owns or is licensed to use, wherever they live — laptop, external SSD, or a future Raspberry Pi/NAS. Metadata and posters from open sources with provenance shown, continue watching/listening with per-profile progress, watchlist, and a request list friends/family can add to that is fulfilled manually from legal sources only. Family profiles each keep their own progress and watchlist. Read-only integration with Jellyfin/Plex/Navidrome if user runs one (builds on the Navidrome entry above; do not build a second media server), plus a TV-friendly, remote-navigable view for his Fire TV setup. Hard boundary, explicit: no torrent or NZB indexer integration, no Radarr/Sonarr/Prowlarr/qBittorrent-style automation, and no auto-downloading of copyrighted media — this catalogues and plays media already owned/licensed, nothing more. Each install starts empty; the user's library data is never bundled or shipped. Original code only.
- Floating companion as a utility dashboard — clipboard, scratch notes, Pomodoro, quick actions (Orion deep dive #10, Quickdash): the companion talks; this is the layer where it also does small utilities in a floating overlay.
- Second-brain compile loop for Kevo memory (user, Dec 11, 2026; unpaused Dec 13, 2026 — proceeds in parallel with the 0.1.67 gate, which is a release criterion, not a queue blocker; supersedes draft #375): raw inbox for notes, highlights and decisions -> compiled local Markdown wiki pages with backlinks and provenance to raw sources -> answers from the wiki -> good answers saved back as new raw notes -> periodic recompile/lint for duplicates, conflicts and stale claims. Statuses draft/distilled/live/rejected; theology, identity and decision pages need user approval before becoming live. Local only, plain files, no cloud memory lock-in. Builds on Kevo long-term memory + Feed the brain above; graph view is secondary to provenance and review. Each install starts with an empty vault; the user's own memory/notes are never bundled, committed, synced or shipped with the app, and vault files must be excluded from repos and release packages. Context-budget guardrail: never load the whole vault, history or tool catalogue by default; retrieve small relevant slices with provenance, prune/defer tool schemas, show a token/context meter, and compact long sessions into reviewed summaries with a clean restart before context rot.

- Push-to-talk dictation into any app (local voice-app video study, Dec 11, 2026; refinement of the Voicebox global-hotkey dictation entry above, not a duplicate): hold a hotkey, a floating "Listening, release to send" pill shows, release and the cleaned text (punctuation, filler removed) is inserted at the cursor in whatever app has focus — Notepad, browser, editor. Local Whisper/Sherpa STT only (see Sherpa entry above); no cloud transcription. Proceeds in parallel with the 0.1.67 gate (Dec 13 unpause); not a release blocker.
- Screen-aware pointing guide overlay (local voice-app video study, Dec 11, 2026): ask "how do I click Don't save?" and Kevo screenshots the screen, finds the exact control (local vision model or OCR + accessibility/UI tree), and draws an arrow + label on an overlay pointing at it ("Click Don't save, middle button"), then walks step by step ("next") for multi-step tasks. Privacy hard rule: screenshots stay on-device, processed locally, never bundled, synced, or uploaded; each install's screen is its own. Proceeds in parallel with the 0.1.67 gate (Dec 13 unpause); not a release blocker.
- Voice app-control commands with destructive-action confirmation (local voice-app video study, Dec 11, 2026): "open a new tab", "close tab", "close Notepad", "open Chrome and search YouTube lo-fi" act on the focused app/browser. Anything destructive or irreversible (Don't save, delete, close with unsaved work) always asks for spoken confirmation first and never guesses; ambiguous targets clarify instead of acting. Proceeds in parallel with the 0.1.67 gate (Dec 13 unpause); not a release blocker.

- Personal mini-app launcher inside AnF + phone companion ("ULTIMATE Second Brain" video study, Dec 11, 2026; proceeds in parallel with the 0.1.67 gate (Dec 13 unpause); not a release blocker): a grid of small single-purpose modules — tasks, habits, day log, people, saved items, voice memos, focus, calendar, files — in one personal app instead of a dozen separate apps, native notifications/GPS where the platform allows. Every module reads and writes the same local vault/graph (builds on Kevo long-term memory + Feed the brain above and the second-brain compile loop queued above), so a voice memo, a habit check and a day-log entry about the same person or goal link to each other instead of living in silos. Hosted on the user's own machine, not the cloud; each install starts empty and the user's own data is never bundled or shipped. Distinct from the floating-companion utility dashboard above (overlay utilities) — this is the full module home screen. Original code only.
- AI-customizable modules, built on request from the phone ("ULTIMATE Second Brain" video study, Dec 11, 2026; proceeds in parallel with the 0.1.67 gate (Dec 13 unpause)): tell Kevo "add my family to the weather module" or "add a workout logger — sets, reps, rest timer" and a coding agent builds or edits that module against the repo conventions, with tests, arriving as a PR/diff the user approves before it installs. Hard rules: sandboxed modules with declared permissions (vault paths, network, notifications), no silent code execution, no module installs or updates itself without approval, generated code is original and reviewed like any other PR. Builds on the skills/plugins panel + local plugin/API server above; this is the user-facing "ask and it appears" half.
- Personal data graph view ("ULTIMATE Second Brain" video study, Dec 11, 2026; proceeds in parallel with the 0.1.67 gate (Dec 13 unpause)): an Obsidian-like graph of relationships across the user's own data — music, journal/day log, people, goals, books, notes, calendar — every node and edge traceable to a real vault record (provenance first, per the second-brain entry above, where graph view was secondary; this queues the view itself). Honest graph of actual links, never decorative fake neurons. Local only; tap a node to open the underlying note/record; filter by type and time. Empty for a fresh install.
- Brain-to-brain API federation, opt-in only ("ULTIMATE Second Brain" video study, Dec 11, 2026; design proceeds in parallel with the 0.1.67 gate (Dec 13 unpause); needs a privacy/security design before any code): permission-scoped, revocable, per-topic sharing between different people's Kevo brains over the local plugin/API server above — e.g. share a reading list or a family calendar slice, never the whole vault. Nothing shared by default; user approves each connection and each topic; either side can revoke instantly and see an audit log of what was shared and when. No cloud relay holding plaintext memory; if a relay is ever needed it carries end-to-end encrypted payloads only. Design doc + threat model first, the user's explicit go-ahead before building.

- In-app model catalog with hardware-fit badges ("AI with 0 restrictions" /
  LM Studio + Magnitude video studies, Dec 11, 2026; proceeds in parallel with the 0.1.67
  gate (Dec 13 unpause); not a release blocker): a curated staff-picks list inside
  Settings > Offline models — each entry shows params, quant, download size,
  and capabilities (vision / tool-calling / embedding), plus a fit badge for
  THIS machine (fits in memory / tight / streams from SSD / won't fit,
  computed from the #378 hardware profile: RAM, disk, Vulkan; integrated
  graphics VRAM stated honestly as shared memory) so nobody downloads a 27B
  model onto an 8 GB laptop. Rank the catalog for this machine by measured
  tok/s (benchmarked locally after download, never vendor numbers), then
  intelligence (tool-calling score where known), then memory. Verified-
  manifest entries only: every catalog model carries a pinned revision,
  exact size and SHA-256 like the 4B/9B brains, verified on download with
  resume + repair; no arbitrary search-and-download of random models, no
  silent swaps — the hardware-aware default brain from the gate stays the
  recommendation and the catalog is the informed override. Original code;
  learn the catalog shape, copy nothing.
- Model loader controls with live memory estimate (same video studies, Dec
  11, 2026; proceeds in parallel with the 0.1.67 gate (Dec 13 unpause)): per-model context length and GPU offload
  layers with an estimated-memory readout that updates as you drag, honest
  CPU-fallback labelling when Vulkan dies (the #376/#378 behaviour surfaced,
  never hidden), settings remembered per model, and "reload last model" on
  launch. Guardrails: warn before a setting the fit badge says won't fit,
  one-tap reset to the gate's known-good defaults, and the self-test must
  still pass before Ready after any loader change.
- Evaluate Magnitude/Extensa-style expert streaming as an optional
  escalation backend (Magnitude + Extensa video studies, Dec 11, 2026;
  proceeds in parallel with the 0.1.67 gate (Dec 13 unpause); evaluation first, no commitment): Magnitude
  (magnitudedev/magnitude, Apache-2.0, verified from its repo Dec 11 —
  spreads sparse-MoE experts across GPU VRAM / RAM / NVMe SSD, ~5% of
  experts active per token, predicts and prefetches upcoming experts,
  profiles the machine and recommends models, OpenAI-compatible API for
  coding harnesses) suggests a bigger MoE brain could run on the user's
  8.3 GB laptop by streaming experts from SSD. Evaluate Extensa alongside
  it (dialectmaterial/extensa, Apache-2.0, verified from its repo
  Dec 11 — C++20/CUDA engine splitting Qwen4-35B-A3B NVFP4, ~36 GB of
  weights, across VRAM / pinned RAM / NVMe, claiming 133-166 tok/s
  decode and 128K context on an RTX 5060 Laptop with 8 GB VRAM + 32 GB
  RAM vs ~10-15 tok/s naive llama.cpp, OpenAI/Anthropic-compatible
  server). Caveat: Extensa requires an NVIDIA CUDA GPU with >= 8 GB
  VRAM and recommends 32 GB system RAM; the user's laptop is 8.3 GB total
  with integrated Vulkan and no discrete GPU, so the RTX numbers do not
  transfer and it may not run there at all — first check is whether it
  runs (incl. its opt-in Vulkan iGPU path), not its headline speed.
  Benchmark both (or the technique in original code) against the proven
  llama.cpp mmap path on that laptop: cold/warm tok/s, prefill with the
  full tool set, RAM, SSD read volume, answer quality on the
  brain-benchmark traces. Do not replace the proven path without
  numbers; if one wins, it lands as an optional escalation backend
  behind the same verified manifest and self-test, never as a silent
  swap. Licence check before any reuse.
- Local model endpoint for coding harnesses (same Magnitude study, Dec 11,
  2026; proceeds in parallel with the 0.1.67 gate (Dec 13 unpause)): expose Kevo's local brain as an
  OpenAI-compatible endpoint so Codex / Cline / Claude Code can run on the
  on-device model — this is a named use case of the local plugin/API server
  already queued above (#373), not a second server: same local-only bind,
  same auth, model named honestly in responses, tool-calling capability
  stated per brain. No cloud relay.
- Chat with files, locally ("AI with 0 restrictions" video study, Dec 11,
  2026; proceeds in parallel with the 0.1.67 gate (Dec 13 unpause)): attach files or a folder to a Kevo
  conversation and ask questions over them — local embeddings/retrieval
  returning small relevant slices with provenance (file + location) instead
  of stuffing whole documents into context (the context-budget rule from
  the second-brain queue above). Nothing leaves the device: indexing,
  embeddings and answers are local; attached folders are read-only unless
  the user says otherwise; removing an attachment removes its index.
  Distinct from "Feed the brain" above (that ingests into long-term memory;
  this is scoped, temporary, per-chat) and from the existing single-file
  chat attach — extend that, do not rebuild it.



- Kevo Reel Studio mini-app ("$0 reel engine" video study, Dec 11, 2026; proceeds in parallel with the 0.1.67 gate (Dec 13 unpause); not a release blocker; builds on the personal mini-app launcher above): one prompt with a topic and/or voiceover audio -> storyboard -> live preview with font/colour/sound tweaks -> render/export a vertical reel, no timeline or manual editing. Local engine only: FFmpeg for cuts/render, Whisper/Sherpa for word-timed captions, Piper for voiceovers — explicitly NOT Edge TTS or any cloud voice (the video's stack used Edge TTS; ours stays offline/free). Motion-graphics templates are original code; HyperFrames (heygen-com/hyperframes, verified Apache-2.0, HTML/CSS/JS -> deterministic MP4 via headless Chrome + FFmpeg) may be evaluated as the render layer with attribution, or an original template engine built instead — decide with a small prototype, never copy template assets.
- Style-reference master sheet ("$0 reel engine" video study, Dec 11, 2026; proceeds in parallel with the 0.1.67 gate (Dec 13 unpause)): analyse 2-3 of the user's own reference reels locally — cut rhythm, transitions, caption style/placement, fonts, colours, sound cues — and save the result as an editable master style sheet (a rule file in the vault) that every Reel Studio generation follows until the user edits it. Learn the style only; never copy footage, audio, or assets from reference reels. Analysis stays on-device; reference files are the user's own and are never bundled or shipped.
- Reel Studio workspace folders with install approval ("$0 reel engine" video study, Dec 11, 2026; proceeds in parallel with the 0.1.67 gate (Dec 13 unpause)): a plain workspace the user can see — Raw Footage / Style Reference / Export — created on first use, empty per install. Any tool install or shell command the studio needs (FFmpeg, Whisper model, render engine) is proposed with what it is and why, and runs only after the user's approval; nothing installs silently. Exports land in Export with the style sheet + storyboard saved beside them for reproducibility.

- Folder-as-agent alignment for the second brain ("Stop Building AI
  Agents. One Folder Helped Me Make $753,000 in 3 Months", Clief Notes /
  Skool, ICM Architect video study, Dec 12, 2026; proceeds in parallel with the 0.1.67
  gate (Dec 13 unpause); not a release blocker; ideas only, original code, no ICM
  code/templates copied). The folder is the workspace, the human stays
  the author (Engelbart augmentation, not replacement): align the
  second-brain compile loop already queued above with a plain,
  portable folder layout the user can see and move — `AGENTS.md`
  (deterministic instructions, injected the same way every run, with a
  small navigation map/index the model follows instead of brittle
  hard-coded pipelines), `context/`, `skills/`, `memory/`, `outputs/`,
  and a permissions manifest — so the same folder works across partners
  and models with no lock-in. Retrieval pulls small relevant slices
  with provenance (file + location) via the navigation map, never the
  whole folder stuffed into context (same context-budget rule as the second-brain entry and Chat with files above; extend those, do not build a second
  retrieval path). Compile writes back into the folder as plain files
  the user can read, diff and export as a zip; optional sync is via the
  user's own Drive/OneDrive permissions, never a Kevo cloud holding
  plaintext memory. Encode opinion/voice as an editable profile file
  (stance, taste, how the user writes, what they refuse) that drafts
  and answers follow; the user edits it, Kevo only proposes changes.
  Human-in-loop by default: email/action drafts are prepared from
  folder context (Gmail MCP style) and shown with the context files
  used; nothing sends or acts without the user's approval. Folder
  health/lint: flag stale context with its age, broken navigation-map
  links, oversized context files, a missing permissions manifest, and
  secrets accidentally present — report first, fix only with approval.
  Boundaries: private/sideloaded only, no public stores, no spending,
  no paywall/premium upsell, no copied ICM/Clief code or templates, no
  secrets in folders (excluded from export/sync by default), each
  install starts empty and the user's own memory/notes/vault are never
  bundled, committed, synced or shipped.

- Second-brain compile loop remainder (user unpaused #375 Dec 13, 2026;
  thin core landed first: shared/domain/second-brain.ts compile/backlinks/
  provenance/cited answers under a context budget/save-back/lint, dashboard
  Compile + Export Wiki). Still queued, gated on the user's real-device use:
  persistent inbox folder + wiki files on disk (today compile is in-memory
  from existing notes + one-file export), ask-the-wiki UI/voice tool wired
  to the local brain rephrasing cited slices, approval UI for
  theology/identity/decision pages, periodic recompile, AnFBooks reuse of
  the shared core for book notes. Hard rules unchanged: local only, each
  install starts empty, the user's memory/notes/vault never bundled,
  committed, synced or shipped.

- Toolbox slice (delphitools study 2026-12-12, allocation matrix in
  Kevo Room research; ideas only, original code, local/offline, no
  uploads/spending): AnF = companion hands only — thin Tools shelf
  (search/greatest hits), colour/contrast for themes, text
  stats/diff/large type for drafts, image compress/convert/metadata
  strip for sharing, audio trim/waveform/voice notes, subtitle
  parse/shift, PDF page ops, QR pairing/share, social crop/matte,
  unit/time calculators as instant commands, password generator.
  NOT in AnF: dev pack (Kevo Room), print imposer, font subsetter,
  heavy background-remover/tracer unless offline proof. Shared core
  library for colour/text/image/subtitle/PDF/QR primitives reused
  across apps; ship only AnF slice, no 92-tool bloat.

## In flight





  Merge note (Grok Test Writer, Dec 11 evening): main's In flight items are settled: Windows workspace recovery merged as #366 (see Done recently); the music follow-ups patch was pushed to staging as ab9918b4.

## Done recently

- Bug Fix (Grok, Dec 14 early), on `integration/grok-kevo` (97bcbc9d; in-flight note a055e65a): Cal Desk starter appointment removed (hand-off from Gap Recovery / The Medic-Recovery, see Needs attention, Grok Gap Recovery, Dec 14 early). Cause: `CalDeskManager`'s constructor set `this.appointments = this.defaultStarter()`, a made-up "AnF Architecture & Product Review" (Engineering Lead, lead@coucou.internal, tomorrow 10:00), and `hydrate()` only replaced the list when something was saved, so a fresh install always showed it. Once the user booked anything, `save()` wrote the starter to storage along with the real booking, so older installs can have it saved. Fix: the constructor no longer seeds, so empty storage gives an empty list; on load, `mergeHydrated()` drops only an untouched generated starter, matched by its id `cal-<time>` with no random suffix (user bookings get `cal-<time>-<rand>`) plus its exact title, attendee name and email, 10:00, 30 minutes and notes. A user appointment that merely shares the title is kept. The panel already had the empty state "No upcoming appointments booked yet.", so no UI change. New `windows/tests/cal-desk-no-starter.test.ts` (4; the fresh-desk and booked-appointment tests failed before the fix). Updated `native-apps-incorporation.test.ts`, whose .ics test relied on the starter. `npm test` 2078/2078 before, 2082/2082 after; `tsc --noEmit` clean; `vite build` OK. Gap Recovery can now add the next Cal Desk appointment to the bare "what's next" answer. UNVERIFIED on a real desktop; see Needs attention (Grok Bug Fix, Dec 14 early, Cal Desk starter).

- Test Writer (Grok, Dec 14 early), on `integration/grok-kevo` (in-flight notes 2aba2683, 160c4619). (1) Queued #3 "Guard against duplicate tool names" (cad52d3f): new `windows/tests/kevo-tool-names-unique.test.ts` (6 tests). The registry (`KEVO_ACTIONS`, `getAllActions`), the full tool list sent to the model (`getOpenAITools()`, one entry per action), `getActionByName` (a second action with the same name would be shadowed in `ACTION_MAP`), and every narrow, broad and full `selectKevoTools` selection have no repeated name; names match the OpenAI-style `^[a-zA-Z0-9_-]{1,64}$`. Injecting a second `conversation_recap` (the Dec 11 case) makes the guard fail: checked by adding a duplicate to `KEVO_ACTIONS` locally (4 of 6 tests red), then reverted. No equivalent guard existed (the round-2 pruning test only checks narrow sets). Note: `getOpenAITools(names)` passes repeated names straight through; its only caller, `selectKevoTools`, dedupes first. The Rust side (`local_ai.rs`) only forwards the TypeScript list. (2) Edge tests for staged work that landed after the Dec 13 late Test Writer run (b7577a1d): new `windows/tests/kevo-dec14-merged-edges.test.ts` (21 tests): 675c1c40 ("play my playlists" with one playlist, one playlist but no player wired, a no-message reminder goes off saying "Reminder.", a reminder message that mentions a timer, "stop the timer in 30 minutes" with no timer, just over vs exactly 24 hours), c44f01df (larger spoken numbers, kitchen measures, no cross-kind conversion, bare "what's next?" / with the wake word, a reminder with no fired flag is pending), fdeb84fb (NaN volume sent as 100, cued/unstarted states ignored, oEmbed empty title / bad JSON / missing channel / empty id, cache id strips only the leading `stream:`, voice: a rejecting player, offline, "something on YouTube"), 6e6da17b (look-alike commands left alone, numbered items, trailing newline, indented ticked CRLF items, whole-word anchors, exact note name first). All pass on the current code; the bugs found are handed to Bug Fix below, not fixed here. `npm test` 2051/2051 before, 2078/2078 after; `tsc --noEmit` clean. UNVERIFIED: voice paths ran through the dispatcher with stubs only (see Needs attention, Grok Test Writer, Dec 14 early).

- Gap Recovery (Grok, Dec 14 early), on `integration/grok-kevo` (6e6da17b): Queued #1 "Insert text after a line in a local note". Kevo (spoken, or typed in the Kevo command box) understands "in my packing note, add sunscreen after towels", "add sunscreen after towels in my packing note" and the same with put/insert/write. New `windows/src/workspace/jarvis/voice/kevo-note-insert.ts`: the note is a saved workspace project matched by name (exact name first, else names containing the words); the anchor is the one line that is the anchor exactly, else the one line containing it as whole words. With zero or several notes or lines, nothing is written and Kevo names the matches ("\"towels\" is in more than one line of your Packing note: \"- beach towels\" and \"- bath towels\". Say the full line, sir. Nothing was changed."), which is the preview for an ambiguous anchor. A list item keeps its marker ("- towels" -> "- sunscreen", a ticked box gets an empty box, numbered items get the indent only, no renumbering); every other byte, CRLF line endings included, is unchanged. Wired as `insertInNote` in `main.ts` (load, insert, `workspace_save_project` with the expected revision; refreshes the editor when the note is open) and passed through `jarvis-command-desk.ts`. Test: `windows/tests/kevo-note-insert.test.ts` (8; the voice-route test fails without the agent change). `npm test` 2043 passed before, 2051 passed, 0 failed after; `tsc --noEmit` clean; `vite build` OK.
  UNVERIFIED: not tried in the running Tauri app or by real voice (Whisper may write "towels," or "Towels." — punctuation is ignored in matching, but other transcription slips are not handled). Check on a desktop: make a note "Packing" with lines towels / sandals, say or type "in my packing note, add sunscreen after towels", and confirm the note shows towels / sunscreen / sandals; then try a note with "beach towels" and "bath towels" and confirm nothing changes.

- Bug Fix (Grok, Dec 14 early), on `integration/grok-kevo` (2f2a6472; in-flight note 9ae19b46): Music Hub Streaming tab hid its own search box (user approved the fix Dec 13). Confirmed. `render()` set `searchLabel.style.display=tab==='streaming'?'none':''`, which hid the header search on the Streaming tab. That was right when the tab was built (d27e4a9c, Nov 10), because the tab had its own `smartSearchInput`. That input was lost when 823e116e overwrote music-hub.ts with a placeholder and the restore in 616a933f brought back the hide line but not the input. Since then the Streaming tab has had no search box, and its empty-state text still says "paste any direct media link above". Fix: removed the one line that hid the header search. The header search already drives Streaming: its input handler sets `streamingQuery`/`directUrlInput`, Enter runs the streaming search, and voice searches put the query in it. The Streaming tab's Search button is unchanged. New `windows/tests/music-streaming-search-visible.test.ts` (2; the visibility test failed before the fix). `npm test` 2041/2041 before, 2043/2043 after; `tsc --noEmit` clean; `vite build` OK. UNVERIFIED on a real device; see Needs attention (Grok Bug Fix, Dec 14 early, Streaming search).

- Test Writer (Grok, Dec 13 late), on `integration/grok-kevo`: the user's approved voice decisions. Step-by-step answers "I only do maths steps, sir." for non-maths, and a step session ends after 2 minutes idle or on an unrelated command; goodnight names only tomorrow's first alarm; routine names have no word limit and run only when a saved routine matches. New `windows/tests/kevo-dec13-approved.test.ts`. See Needs attention (Grok Test Writer, Dec 13 late).

- Audit and Cleanup (Grok, Dec 13 late), on `integration/grok-kevo`, applying the user's Dec 13 decisions: 76136b51 removed 42 dead files in the old domain folders; 46347731 made `windows/src/workspace/audius.ts` the one Audius client (Kevo's voice search moved there unchanged, `jarvis/voice/audius-search.ts` removed); `parked/unused-ideas-2026-12` pushed at e5c147da and 9e7f1277 removed the six unused idea files from staging; c2188ee6 stopped tracking `.codebase-memory/graph.db.zst` and ignored it. After rebase onto f97d54d0: `tsc --noEmit` 0 errors, `vite build` OK, `npm test` 2019 pass / 0 fail. `BRANCH-ARCHIVE.md` added for the `grok/*` branches; no branch deleted (awaiting the user's direct confirmation). `build-loop/` only recommended, unchanged.
- Bug Fix (Grok, Dec 13 late / Dec 14), on `integration/grok-kevo` (fdeb84fb; in-flight note ffc22d64): Music Hub YouTube embed fixes user asked for Dec 13, 11:28 PM PT. (1) Play/Pause button and Space read `audio.paused`, which is always true for a YouTube item (the audio element is emptied), so pressing them while a video played sent playVideo again and the icon stayed on Play; they now ask `isPaused()` (the embed state for YouTube, `audio.paused` otherwise), and the hub follows the embed's onStateChange/infoDelivery (playing/paused) so its own controls update the icon. (2) Volume/mute: an `audio` volumechange listener passes every hub change (slider, +/- keys, Mute, M key, voice) to the embed as setVolume 0-100 plus mute/unMute, and again on the embed's onReady. (3) Pasted links (playDirect), played picks and YouTube search plays now register stream-cache metadata (`youTubeTrackMetadata`), so `refresh()` rehydrates them after a reload. (4) oEmbed title lookups go through `fetchYouTubeTitle` (AbortController, 5 s, body included) and fall back to a plain title, so Play link cannot hang (Codex P1 #402). (5) Voice: "play X on YouTube", "search YouTube for X" and the youtube_search action play the top keyless (Piped/Invidious) YouTube hit in Music Hub's embed via new `playYouTube`; "play/open YouTube" opens the hub's YouTube lane; the browser only where no hub is wired (older tests keep that path). KEVO-MAP.md and CHANGELOG updated. No existing YouTube iframe helper in AnF, AnFBooks or AnFSpanish; new helpers in youtube-lane.ts. No CSP/tauri config change. New `windows/tests/music-youtube-embed-control.test.ts` (13; the 7 wiring/voice tests failed on the old code, the 6 helper tests could not build before the helpers existed). `npm test` 1972 pass, 0 fail (before: 1959); `tsc --noEmit` clean; `vite build` OK.

- Bug Fix (Grok, Dec 13 late / Dec 14), on `integration/grok-kevo` (675c1c40; in-flight note 6ead0d3a): five AnF voice bugs found by Test Writer, which user asked to have fixed Dec 13, 11:12 PM PT. origin/main (ac54da12) was already in staging; no Test Writer tests or fixes for these were pushed. (1) "play my playlist" / "play the playlist" / "play a playlist": the `kevo-playlist.ts` play regex took "my" / "the" / "a" as the playlist name. These now parse as `play-unnamed`: the user's only playlist plays; with several, Kevo lists them and asks which one; with none, it says there are no playlists. A named playlist ("play my Chill playlist") is unchanged. (2) "remind me in an hour" / "remind me in 30 minutes" (no message) went to the timer branch (`\bremind me in\b`) and answered "Timer set for …" without saving a reminder. It now saves a reminder with the message "Reminder" and says "I will remind you in …"; "remind me in an hour to stretch" is unchanged. (3) "stop the timer in 30 minutes" matched `\b(cancel|stop|clear)\b.*\btimers?\b` and cancelled at once. There is no scheduled-stop mechanism, so it now leaves the timer running and says "The timer is still running. I can only stop it now, not in 30 minutes; say "cancel the timer" to stop it now." Plain "stop the timer" and "cancel the 5 minute timer" still cancel. (4) "timer for 200 hours": `parseDuration` returns null above its 24-hour limit, so the reply was "For how long?". It now says "I can set a timer for up to 24 hours."; "set a timer" with no length still asks "For how long?". (5) goodnight: a throwing `playTracks` threw out of `processVoiceInput` after the volume was lowered. The call now treats a throw as a mix that did not start, so the reply and the 30-minute sleep timer still follow. New `windows/tests/kevo-voice-bugs-dec14.test.ts` (13 tests, 7 red before the fix). `npm test` 1931/1931 before, 1944/1944 after; `tsc --noEmit` clean; `vite build` OK. UNVERIFIED by real voice on a desktop; see Needs attention (Grok Bug Fix, Dec 13 late, voice bugs).

- The Medic-Recovery (Grok, Dec 13 late / Dec 14) — three items user approved Dec 13, 11:19 PM PT, on `integration/grok-kevo`:
  1. "All time" listening recap: song and artist totals now read in hours and minutes ("125 h 30 min", "45 min" under an hour), via new `allTimeDurationText` in `windows/src/workspace/music-hub.ts`. The This-year list keeps m:ss. Test: `windows/tests/music-recap-all-time.test.ts` (+2).
  2. Bare "what's next" / "what is next" / "what's up next": while something is loaded in the Music Hub (`getCurrentTrack()` not null, paused counts as loaded) it still answers about the queue; when nothing is loaded it answers about the next pending reminder from the same store as "list my reminders" (`nextReminder`, `formatNextReminderReply` in `kevo-queue.ts`). "what's next in the queue", "what's in the queue" and "what is playing after this" stay music. Kevo has reminders but no calendar-events lookup, so only reminders are used. A song not in the library still gets 'I could not find "X" in your music library, sir.'; `queueTrack` in the Music Hub only looks in the library, no streaming search (confirmed, unchanged). Test: `windows/tests/kevo-whats-next-reminder.test.ts` (7).
  3. Unit conversion: spelled-out amounts ("five km to miles", "twenty five pounds in kilos", "a hundred fahrenheit in celsius", "half a litre in cups"; `spokenNumber`), volume units (ml, litres, cups, pints, quarts, gallons, fluid ounces, teaspoons, tablespoons; US customary by default, UK/imperial noted in a comment), and "kilo(s)" as kilograms. Currency still falls through: "convert 100 dollars to euros" reaches `convert_currency`. Test: `windows/tests/kevo-unit-convert-spoken-volume.test.ts` (6).
  Checks: `npm test` 1959 passed, 0 failed (1944 before, after Bug Fix 675c1c40 landed; 1931 before that); `tsc --noEmit` clean; `vite build` ok. The new tests fail to load on the old code (new exports missing).
  UNVERIFIED: none of this was tried by voice or seen on a real desktop. Check: open Listening recap and read the All time rows; say "what's next" with music playing and with nothing loaded and a reminder set; say "half a litre in cups" and "twenty five pounds in kilos". Paused music counts as "playing" for the bare "what's next"; the user/Kevo to say if paused should count as nothing playing.
- Test Writer (Grok, late Dec 13), on `integration/grok-kevo`: the user's four AnF behaviour decisions of Dec 13 applied, each with a failing test first in new `windows/tests/kevo-user-decisions-dec13.test.ts` (47 tests). (1) Per the user's decision Dec 13: a reminder with the time said after the message ("remind me to pray at 7 am", "remind me to call mum at 7:30 pm", "remind me to pray tomorrow at 7 am", "remind me to pray tomorrow", "remind me about the meeting tomorrow") is set directly for that time (clock time: next occurrence, or tomorrow when "tomorrow" is said; "tomorrow" alone: 24 hours from now, like "remind me tomorrow to ..."). A time with no message ("remind me tomorrow", "remind me at 7 AM", "remind me at 7 am tomorrow", "set a reminder for 7 am tomorrow") and times the parser cannot place (tonight, on Friday, "at 25") still ask when and create nothing. (2) Per the user's decision Dec 13: "half volume" / "set the volume to half" set the Music Hub volume to 50% (`music-hub.ts` changeVolume), not half the current level. (3) Per the user's decision Dec 13: any snooze command when no reminder went off in the last 30 minutes replies "There's nothing to snooze." and changes nothing; `pickReminderToSnooze` no longer falls back to the next upcoming reminder. The Rust `kevo_schedule.rs` only snoozes the reminder id the TypeScript picker passes it and picks nothing itself, so it needed no change and was not modified. (4) Per the user's decision Dec 13: "what is the meaning of life", "meaning of love" and similar idea questions (happiness, death, existence, everything) go to the AI; "what is the meaning of serendipity", "define life", "what does life mean" still go to the dictionary. Older tests that pinned the previous behaviour were updated (lookalike-edges reminder cases, seek-snooze-wiring, snooze-recurring, volume-relative). `npm test` 1931/1931 before, 1978/1978 after; `tsc --noEmit` clean. UNVERIFIED on a real desktop with a microphone and audio. The bugs handed to Fixer ("play my playlist", "remind me in an hour", "stop the timer in 30 minutes", "timer for 200 hours", goodnight crash) were not touched.

- Bug Fix (Grok, Dec 13 evening, voice polish), on `integration/grok-kevo` (c2e01bc4): user approved on Dec 13 the three voice improvements proposed Dec 11. (1) More than 20 dice ("roll 21 dice", "roll 21d6", "roll twenty-one dice", "roll fifty dice") now gets the spoken reply "I can roll up to 20 dice at a time." instead of falling through to the AI; the limit stays 20, and "roll a d1", a d0, 0 dice and dice with more than 100 sides still fall through as before. (2) Spelled-out skip and snooze amounts work like the digits: "skip thirty seconds", "skip ahead thirty seconds", "skip forward two minutes", "go back ten seconds", "snooze twenty minutes", "snooze for two minutes"; minutes are new for skip in digits too ("skip ahead 2 minutes"), and snooze now takes any minute count in digits or words instead of only 5/10/15/30. Number words come from one new `parseSpokenCount` next to the dice `NUMBER_WORDS` in `kevo-fun.ts`. (3) New `normalizeCommandText` at the start of `processVoiceInput` turns curly apostrophes into straight ones and drops a trailing comma, semicolon, colon or ellipsis; note and remember requests keep their text as said. Files: `windows/src/workspace/jarvis/voice/jarvis-voice-agent.ts`, `kevo-fun.ts`, new `windows/tests/kevo-voice-polish.test.ts` (9 tests, 5 red before). `npm test` 1916/1916 before, 1925/1925 after; `tsc --noEmit` clean; `vite build` OK. Duplicate check: AnFBooks and AnFSpanish have no voice command dispatcher. origin/main (152b4bf3) was pulled but not merged: it still conflicts with staging in COORDINATION.md only (Docs bot note, left for Kevo/user). UNVERIFIED by real voice on a desktop; see Needs attention (Grok Bug Fix, Dec 13 evening, voice polish).

- Bug Fix (Grok, Dec 13 evening, Gradle cache): user approved on Dec 13 adding Gradle dependency caching to the Android CI. No workflow change was made or pushed: both Android workflows (`.github/workflows/android.yml` and `android-emulator-smoke.yml`) already cache `~/.gradle/caches` and `~/.gradle/wrapper` with `actions/cache@caa29612` (v5), added Dec 11 in 6a0013ca/be4fd0ae, which are on main. Adding another cache would duplicate it. The cache does work within one PR: staging PR #398 runs restore it ("Cache hit", about 304 MB). It does not help a NEW PR, because GitHub saves a cache from a pull_request run under `refs/pull/N/merge`, and only re-runs of that same PR can restore it. Every Android 429 failure checked after Dec 11 (runs 49037666204, 49177121414, 49178743041, 49178743096) logged "Cache not found for input keys: gradle-Linux-...". PR #405's first runs (49199827737, 49199827778) also missed and saved their own copy under `refs/pull/405/merge`. There is no `gradle-Linux-*` cache under `refs/heads/main`, and the Android workflows only run on pull_request and workflow_dispatch. See Needs attention below.
- Bug Fix (Grok, Dec 13 evening), on `integration/grok-kevo`: "In-app feedback + tip jar (user, Dec 9)" moved from Queued to Done (user approved Dec 13). Checked on staging b0abc258 and main 152b4bf3: the feature is already built and the email fallback is already wired, so no app code changed. Settings "Feedback & support" (`windows/src/settings/main.ts`) has Report a bug and Suggest a feature (separate GitHub issue templates), "Email us" = `mailto:alwaysnforeverapps@gmail.com?subject=AnF%20feedback`, and "Buy me a coffee on Ko-fi" = https://ko-fi.com/alwaysnforever1; every link goes through `Bridge.openUrl`. The desktop `open_url` command (`windows/src-tauri/src/lib.rs`, #390 merged Dec 12) allows http(s) plus exactly that mailto (bare or with `?subject`), no other mailto. The user's personal Gmail is not used anywhere in the feature. No price, tip amount, Ko-fi link, licence or paywall changed. Duplicate check: AnFBooks uses the same address in its footer "Email us" (allowlisted in its desktop and Android shells); AnFSpanish has no email fallback. `windows/tests/settings-feedback-links.test.ts` 5/5, `npm test` 1916/1916, `tsc --noEmit` clean. No new test: there was no failing behaviour to reproduce. UNVERIFIED on installed apps: see Needs attention (Grok Bug Fix, Dec 13 evening, tip jar).

- Docs and Release Notes (Grok, Dec 13 evening): the COORDINATION.md merge conflict between origin/main (152b4bf3, #405/#406) and integration/grok-kevo was resolved by 859cb2d5 (Merge main into integration/grok-kevo, keeping both sides) and merged to main as #398, ac54da12, on Dec 13, 2026 at 8:34 PM PT.

- Test Writer (Grok, Dec 13 evening), on `integration/grok-kevo` (4239916c): edge tests for #402 (YouTube embed lane), #401 (prompt pruning round 2) and #400/#403 (music island). origin/main (#399-#403) was merged into staging first (clean merge 47e3343c, pushed with the in-flight note 0b7f11ff). New `windows/tests/youtube-lane-edges.test.ts` (6 tests): pasted link shapes (no scheme, m., youtu.be share links with `?si=`, shorts, live, padded ids, watch-in-playlist), look-alike hosts (`youtube.com.evil.com`, `youtube.com@evil.com`, links inside another site's query, `notyoutube.com`), extracted googlevideo hosts, autoplay-off embeds, picks surviving bad storage, dedupe to the front and the 200 cap. New `windows/tests/kevo-tool-pruning-r2-edges.test.ts` (7 tests): compact schemas never strip descriptions from the registry itself, optional enums and `required` survive, named lists keep caller order and drop unknown names, follow-ups ("make it twenty" after a timer, "and another one" after dice) stay above the score floor through history, a request matching nothing sends only the core tools, the floor applies only to the narrow limit, and narrow sets stay core-first, deduped and within 12. New `windows/tests/music-island-edges.test.ts` (4 tests): transparent, near-black and near-white cover pixels never tint the glow, saturated colour outweighs grey, every glow channel stays between 31 and 153, RGB data without alpha, and YouTube lane tracks (incl. pasted playlists) wear the YouTube badge. Bug found and fixed (1 test red before the fix): `parseYouTubeLaneId` read the playlist embed path `embed/videoseries` as a video id ("videoseries" is 11 letters), so a pasted playlist link was rewritten by `ensurePlayable` into a single-video embed of "videoseries" with the list dropped, and pasting `youtube.com/embed/videoseries?list=...` did the same; it now returns no video id for that path and the playlist embed is kept (`youtube-lane.ts`, 1 line + comment). `npm test` 1899/1899 after the main merge, 1916/1916 after; `tsc --noEmit` clean. Duplicate check: AnFBooks and AnFSpanish have no YouTube lane or tool pruning.

- Media ad blocking (Grok, Dec 13 evening), on `integration/grok-kevo`: user asked for Brave-style ad blocking for anything AnF plays. The only ad-bearing surface found is the Music Hub's YouTube embed (`youtube-nocookie.com/embed`, the fallback when a pasted YouTube link has no Piped/Invidious stream or Audius match): Piped/Invidious/googlevideo audio, Audius, Internet Archive, Subsonic and local files carry no player ads, and the workspace CSP already acts as a strict network allowlist for the app's own frames. New `windows/src-tauri/src/media_ad_shield.js`, injected by `lib.rs` into every frame of the workspace window (`initialization_script_for_all_frames`), always on, no setting; it returns at once outside youtube.com / youtube-nocookie.com frames. Inside them, adapting Brave Shields' three layers in original code (no Brave code, no EasyList or other third-party list): page-script layer strips `adPlacements`/`adSlots`/`playerAds`/`adBreakHeartbeatParams` from player data (JSON.parse, Response.json, ytInitialPlayerResponse); network layer answers ad and ad-measurement requests (doubleclick, googlesyndication, googleadservices, IMA SDK, `/pagead/`, `/api/stats/ads`, `/get_midroll_info`, `/ptracking`, `/pcs/activeview`) locally via fetch/XHR/sendBeacon; cosmetic layer hides ad overlays; last resort mutes and skips an ad the player flags with `.ad-showing` (MutationObserver, no polling). New `windows/tests/media-ad-shield.test.ts` (6 tests, node:test, runs the real script in a vm frame). No new hosts, so no CSP change; no network calls added.

- Test Writer (Grok, Dec 13 AM), on `integration/grok-kevo` (11553841): edge tests for #394 (goodnight says what actually happened) and the TypeScript side of #396 (honest engine label). origin/main (#394, #396) was merged into staging first (ebf3e90b; COORDINATION conflict kept both sides; the staging #391 edge test that pinned `Engine CPU` now expects #396's `Engine local`). In-flight note 3c473909. New `windows/tests/kevo-goodnight-honest-edges.test.ts` (9 tests): player answers ok:false or nothing, no Music Hub at all, a player without a library getter, volume without a player, the mentioned 30-minute sleep timer really running, a library with no calm tags, and a mixed library whose calm-tagged tracks are picked. New `windows/tests/kevo-engine-label-edges.test.ts` (11 tests): `inferenceLabel` with empty/`Local`/CPU/GPU devices, `engineResidencyNote` with no device and with the pinned CPU launch on low RAM, the self-test report `device` (reported, null, no command), and the Command Desk System card's Inference value (CPU, GPU, failed call -> plain `Local`). Bug found and fixed (1 test red before the fix): when the library has no calm genre tags, `buildMoodQueue` shuffles the whole library (e.g. rock) and goodnight still said "calm mix started"; it now says "a shuffle of your library started (no calm genre tags found)" (`jarvis-voice-agent.ts`, 2 lines). `npm test` 1861/1861 after the main merge (1860/1861 before the stale #391 assertion was updated), 1881/1881 after; `tsc --noEmit` clean. Rust `local_ai.rs` (#396) not run: box rustc 1.85.1, lockfile needs 1.92 (see Needs attention).

- Gap Recovery (Grok, Dec 13), on `integration/grok-kevo` (8745bc9d): Proposed "All-time tab in the listening recap" (Competitor Watch, Dec 11 PM). The Music Hub's Listening recap keeps its this-year list and now adds "All time" (since the first year heard, total minutes, top 10 songs) and "Top artists, all time" (top 5), built from the same local `listening.seconds` record (keys `year|trackId`, never pruned by year, so the Proposed UNVERIFIED about earlier years is settled: they are kept until "Clear listening totals" or the 10,000-entry cap). Reuses `computeListeningStats` (voice already sums all years); new exported `allTimeRecap` in `music-hub.ts`. A removed track counts in the total but is never named; no All time section when nothing was heard. New `windows/tests/music-recap-all-time.test.ts` (8 tests). `npm test` 1852/1852 before, 1860/1860 after; `tsc --noEmit` clean; `vite build` OK. Rust not touched. Stranded `grok/*` check: no new `grok/*` branches since Dec 2; the leftovers (vault helpers, workspace context snapshot, focus sessions) still wait for the user/Kevo (Gap Recovery Dec 9); seed-based similar tracks and the daily briefing are already in main (`kevo-recommend.ts`). AnFBooks and AnFSpanish have nothing stranded either.

- Test Writer (Grok, Dec 13 early), on `integration/grok-kevo` (ee02f547): edge tests for #392 instant commands and #391 residency diagnostics. Staging had been merged as #381 and its branch deleted, so it was re-created from main 9be8fe8d (in-flight note f99c8ffd). New `windows/tests/kevo-instant-lookalike-edges.test.ts` (78 tests): song titles / list items containing a command word ("play Wake Me Up by Avicii", "play Pause by Pinkfong", "add Pomodoro to my shopping list"), each cancel reaching its own engine (sleep timer, Pomodoro, alarm, timer), 42 look-alike questions, refusals and empty verbs that must not act, reminder time-word edges, and `engineResidencyNote` edges. Bug found and fixed (13 tests red before the fix): "remind me tomorrow", "remind me at 7 AM", "set a reminder for 7 am", "remind me tonight to pray", "remind me on Friday to call Mum", "remind me to pray at 7 am" and similar set a reminder one minute out with the time words as its message; they now ask when (`reminder_unclear`) and create nothing; time-first forms ("remind me at 7 AM to pray", "remind me tomorrow to call Mum") and durations are unchanged. `npm test` 1774/1774 before, 1852/1852 after; `tsc --noEmit` clean. Rust (#391 `local_ai.rs`) not changed and not run: the box has rustc 1.85.1, the lockfile needs 1.92 (see Needs attention).

- Kevo triage (Dec 12 evening PST): staging batch #381 merged to main (15f51db) after independent review — step-by-step maths/percentage working, timed mixes, goodnight routine, dead shim removal, Dec 12 audit/docs. Its Android packages leg failed first on Maven Central HTTP 429 (run 49061803391 attempt 1, Gradle cache restored 0 entries on the PR leg); rerun of the failed job passed, all other checks green. Also merged since the entries below: #378 first-run readiness gate, #389 tool-schema pruning, #390 dedicated apps email, #391 brain residency, #392 instant commands 44/44, #393 folder-as-agent queue. 0.1.67 gate still open: laptop retest under normal load after #391/#392, then the user's tap; no release triggered. Draft #375 (second-brain) stays after release. (Superseded Dec 13, 2026: user unpaused queue blocking; second-brain proceeds in parallel — see top.) UNVERIFIED: new voice commands on a real desktop.

- Bug Fix (Grok, Dec 12), on `integration/grok-kevo`: fixed the Linux "Kevo CI gate" failure on the tip question.
  Root cause: since 9dcc3f08 the model sends "Calculate a 15 percent tip on a 60 dollar restaurant bill step by step."
  to the `step_by_step` tool; 723138c2 made `explainMath` return no steps for percentages, and the tool then answered
  "I can show the working step by step for plain arithmetic only, sir." (the local voice path skipped step-by-step
  for such questions, the AI tool path did not). The 14.2 s was the model generating that tool call; the CI limit for
  this case is 15 s (7,500 ms x2), so only the missing "9" failed. Fix: new `explainPercent` in `kevo-steps.ts` works out
  "N percent (tip) of/on M" (percent / 100, times the amount, and for a tip add it to the bill); the `step_by_step` tool
  and the voice dispatcher say the whole working, ending with the result. Plain arithmetic is unchanged (still one step
  at a time). New `windows/tests/kevo-steps-percent.test.ts` (6 tests); the Test Writer's "does not take a maths
  question it cannot work out" test now uses "how to tie a tie", and checks the tip question is answered with 9.
  Reproduced locally with the real Q4_K_M model on dc0fd378: same failure. After the fix the full gate passes
  (phrase list 100%, performance suite 13/13; the tip query is answered locally in 1.6 ms). `npm test` 1672 pass,
  0 fail; `tsc --noEmit` clean; `vite build` OK. Rust not touched.

- Grok (Audit and Cleanup) Dec 12 - weekly audit refreshed in `AUDIT-REPORT.md` on `integration/grok-kevo`. One cleanup: `160ddce3` removes the unused re-export shim `windows/src/workspace/answer-evidence.ts`. Typecheck 0 errors, `vite build` OK, `npm test` 1665 pass / 0 fail before and after. No branch deleted.

- Test Writer (Grok, Dec 12 early), on `integration/grok-kevo` (723138c2): tests for the staged step-by-step,
  timed mix and goodnight voice commands (9dcc3f08, 98603899, 8d92df75, 3062396c). No queue item taken (Queued has
  no test work). Main not merged (its 18 newer commits are queue notes and build-loop docs; not needed). Staging was
  red: `npm test` 1653 pass / 1 fail and `tsc --noEmit` 2 errors after those commits. Bugs reproduced with failing
  tests, then fixed: step-by-step answered with placeholder steps ("Starting with … → parsed", "computed",
  "answer"), which broke the performance test for "Calculate a 15 percent tip … step by step"; `explainMath` now
  works out + − × ÷ (spoken or symbols, × and ÷ first, left to right) and returns no steps for anything else, which
  then goes on as before. While a step session was open, any sentence containing next / repeat / go back was taken
  ("next song", "go back 10 seconds", "repeat this song", "what's the next holiday"); only the bare words move the
  steps now. Goodnight sent the Music Hub `{kind:'set', percent:20}` but the hub reads `level` (volume NaN; the tsc
  error), its 30-minute sleep timer did nothing when it ended (now pauses the music, like "sleep timer"), and any
  sentence with "good night" in it started the routine ("play goodnight moon"); now only "good night"/"goodnight",
  optionally with "Kevo" or "sir". The AI tool `step_by_step` fails honestly when there is no working. New
  `windows/tests/kevo-steps-goodnight-timed-edges.test.ts` (11 tests, 8 failed before); `kevo-steps.test.ts` updated
  from the placeholder steps. Timed mixes: no bug found (3 tests). `npm test` 1665 pass, 0 fail; `tsc --noEmit`
  clean; `vite build` OK. Rust not touched, `cargo test` not run.
- Kevo (Dec 11 evening), on `integration/grok-kevo`: merged main (e5d8b554) into staging for PR #363, resolving CHANGELOG.md, COORDINATION.md (main's Done/Needs-attention history restored) and `music-hub.ts` (SponsorBlock #368 + crossfade #370 kept with the staging voice wiring); fixed the native daily-reminder snooze gap noted below — `snooze_reminder_in` clears `recurring` for an already-fired reminder, with Rust test `snoozing_a_fired_daily_reminder_keeps_one_daily_copy`. PR #363 stays draft for independent review.

- Test Writer (Grok, Dec 11 evening), on `integration/grok-kevo` (main merged first, f7c848b6: #366, #371, #372, #373; COORDINATION In flight conflict settled, see the merge note under In flight). No queue item taken: Queued has no test work (the seven new Ultron/Darwin items are features; the rest needs a real desktop, Windows or user). The only feature merged since the last run is #366 (Windows workspace recovery on reopen); its code is `#[cfg(windows)]` in `platform/windows.rs` and its tests (`tests/workspace_reopen.rs`, `#![cfg(windows)]`, `--ignored`) need a Windows desktop session, so no test was added and nothing could be run for it here (UNVERIFIED, see Needs attention). #371 is workflow-only; #372 and #373 only queue ideas. Suite on the merged staging: `npm test` 1626 pass, 0 fail; `cargo test` (CI's placeholder resources, hook built first) 229 pass, 0 fail, 13 ignored; `workspace_reopen` compiles to 0 tests on Linux.
- Test Writer (Grok, Dec 11 PM), on `integration/grok-kevo` (main merged first: #365, workflow only, no conflict): tests for the staged liked songs, last song and relative volume commands (5ea5172b, 7fef02ac, 41f39c85, c18647ed). No queue item taken (Queued has no test work: feedback/tip jar landed in #358, the rest needs a real desktop, Windows or user). Three bugs reproduced with failing tests, then fixed (4a980144): "play my favourites" (UK spelling) and "play my favorite songs" searched for a song called "my favourites"; "what's the last song" got "Standing by" although "what is the last song" worked; the volume went up by a percentage only, so "quieter by 20%", "turn it down by 20 percent" and "decrease the volume by 10" got "Standing by", and "turn the volume up by 20%" was not understood (down is now a negative percent; the hub already adds percent/100). New `windows/tests/kevo-music-voice-edges.test.ts` (4 tests, all failed before), which also brings back the `parseLastSongRequest` checks c18647ed removed as "flaky under the test bundler": they passed in every run here. `npm test` 1626 pass, 0 fail (before: 1622 after Gap Recovery's 61690eb3); `tsc --noEmit` clean; `vite build` OK.
  This run had also written code for the red e3cae72d tests, but Gap Recovery marked that work In flight first (6428761e) and pushed it (61690eb3), so this run dropped its copy and built on theirs.

- Gap Recovery (Grok, Dec 11 PM), on `integration/grok-kevo` (54236558): staging was red. e3cae72d ("timer remaining, spoken unit conversion, find-my-note phrases") added three test files but none of the code, so `npm test` had 7 failures (1606 pass). The code is now in: (1) "how much time is left on the timer", "how long until the timer goes off", "time left on my timer", "timer status" answer from the countdown timers, which now keep their end time (soonest first; a "remind me in ... to X" says "until your reminder to X"); the word timer is required, so Pomodoro and sleep timer questions are untouched. New `kevo-timer-left.ts`. (2) "convert 5 km to miles", "what is 100 fahrenheit in celsius", "5 km in miles", "how many miles in 5 km", "how many feet are in 3 metres" answer offline with the existing `convertUnits` (length, mass, temperature); anything else ("convert 100 dollars to euros") goes on to the rest of Kevo as before. `parseConversionRequest` in `kevo-unit-convert.ts`. (3) "find my note about the meeting", "find the note on X", "do I have a note on X", "is there a note about X" run the same vault search as "search notes for X". New `windows/tests/kevo-timer-convert-note-edges.test.ts` (9 tests) beside the 8 from e3cae72d. `npm test` 1622 pass, 0 fail (before: 1606 pass, 7 fail); `tsc --noEmit` clean; `vite build` OK. This full run also covers the liked songs / last song / relative volume entries below that said "npm test pending full run".
- Bug Fix (Grok, Dec 11 AM), on `integration/grok-kevo`: the Windows leg of CI failed on and off (main 6105132f, staging c18647ed and 4 staging runs on Dec 10) in `files::tests::ingest_copies_and_never_overwrites` ("a file copied just now was swept as if it were a week old"). Cause: a race in the drop inbox. On Windows `std::fs::copy` (CopyFileEx) gives the copy the source's old timestamp until `ingest` restamps it; a sweep running at that moment for another drop (in CI, the 12-thread byte-drop test) deleted the fresh copy. Real users could hit it by dropping an old file while another drop lands. Fix in `windows/src-tauri/src/files.rs`: one inbox lock held from copy to restamp and during each sweep (copy step moved into `copy_into`). New test `a_sweep_from_another_drop_never_removes_a_copy_still_being_stamped` (300 copies of a week-old file while another thread sweeps). On the Grok box (Linux, where the copy does not carry timestamps) the race was reproduced by making the copy keep the source time the way CopyFileEx does: 153–258 of 300 copies deleted before the fix, 0 after. `cargo check --all-targets`, `cargo clippy -D warnings` clean; `cargo test` 229 pass, 0 fail (twice); `npm test` 1605 pass, 0 fail; `tsc --noEmit` clean; `vite build` OK.

- Grok (Dec 11 PM), on `integration/grok-kevo`: Proposed "Play my liked songs" by voice. "play my liked songs", "play my favorites" now start the Liked mix. New kevo-liked.ts, tests/kevo-liked-voice.test.ts. npm test pending full run.
- Grok (Dec 11 PM): Proposed "What song was that?" / "what was the last song?". Answers from recent list. New kevo-last-song.ts, tests. 
- Grok (Dec 11 PM): Proposed relative volume "louder by 20%", "half volume". Extended VolumeRequest and parseVolumeRequest. tests/kevo-volume-relative.test.ts.
- Gap Recovery (Grok, Dec 11 AM), on `integration/grok-kevo`: Proposed "Playback speed by voice" (Competitor Watch, Dec 11 AM). "play at 1.5x", "set the speed to 1.25", "slow down" / "play slower", "speed up" / "play faster", "normal speed" and "what speed is this playing at?" now change or read the Music Hub's own speed setting (0.75, 1, 1.25, 1.5, 1.75, 2), the same one its Speed select and chips change. Before, "play at 1.5x" was searched for as a song and "slow down" got "Understood, sir ... Standing by". "slow down" / "speed up" move one hub step and say when already at the slowest or fastest; a speed the hub does not have ("play at 3x", "1.1") is refused and lists the speeds. New `windows/src/workspace/jarvis/voice/kevo-speed.ts`, hub `setPlaybackSpeed` / `getPlaybackSpeed`, wired in `main.ts`; new `windows/tests/kevo-speed-voice.test.ts` (13 tests; 7 failed before the change). `npm test` 1591 pass, 0 fail (before: 1578); `tsc --noEmit` clean; `vite build` OK. No stranded `grok/*` feature was rebuilt: the leftovers (vault helpers with no screen, the workspace context snapshot) still wait for the user/Kevo.
- Test Writer (Grok, Dec 11 AM), on `integration/grok-kevo`: tests for the staged dictionary lookup by voice (5a048003, Gap Recovery). No queue item taken (Queued has no test work: feedback/tip jar already landed in #358, the rest needs a real desktop, Windows or user). One bug reproduced with a failing test, then fixed (addf6d75): "what's the definition of serendipity?" was not recognised as a dictionary question and went to the AI, although "what's the meaning of serendipity" and "what is the definition of serendipity" were. `parseDefineRequest` now accepts "what's" beside "what is" for "the definition of"; "what's the definition of this/that" and longer questions still go to the AI. New `windows/tests/kevo-define-voice-contraction.test.ts` (3 tests; 2 failed before the fix). `npm test` 1578 pass, 0 fail (before: 1575); `tsc --noEmit` clean; `vite build` OK.
- Gap Recovery (Grok, Dec 11 early), on `integration/grok-kevo`: Proposed "Local dictionary lookup by voice". "define serendipity", "define the word serendipity", "what does serendipity mean?", "what is the definition of serendipity" and "meaning of serendipity" now read the definition from the existing `kevo-dictionary.ts` lookup (dictionaryapi.dev), behind the online lookups switch. Before, all of these got "Understood, sir ... Standing by". The lookup existed only as the AI tool `define_word`. Phrases and ideas ("what does this mean", "what does love mean to you", "define success in business") still go to the AI. New `windows/tests/kevo-define-voice.test.ts` (7 tests). `npm test` 1575 pass, 0 fail; `tsc --noEmit` clean; `vite build` OK. Stopwatch start/stop/lap from the same Proposed list already works ("start stopwatch", "lap").
- Test Writer (Grok, Dec 11 early), on `integration/grok-kevo`: tests for the staged conversation recap, repeat last reply and status check (7212f5d1, 46393581, 2e5c3087) and the Music Hub voice queue (3662e362). No queue item taken (Queued has no test work). Three bugs reproduced with failing tests, then fixed (6ea2a852):
  (1) `kevo-actions.ts` imported `formatRecap` twice and listed `conversation_recap` twice, so `tsc --noEmit` failed on staging (TS2300 Duplicate identifier) although `npm test` passed (1559/0). The duplicate import and the duplicate action are removed; typecheck is clean again.
  (2) "say it again" and "again" (the new repeat phrases) read only the saved AI conversation, so after a joke or "what time is it" they repeated an older AI answer or said "I have not said anything yet, sir." They now repeat the last thing Kevo said, like "say that again", and count as a repeat, so a pending trivia question stays open.
  (3) The recap ended turns with a doubled full stop ("... capital of France..") and put ". " after questions. It now keeps each turn's own "?" and adds a full stop only where a turn has none.
  New `windows/tests/kevo-recap-repeat-status-wiring.test.ts` (9 tests; 7 failed before the fix). `npm test` 1568 pass, 0 fail; `tsc --noEmit` clean. The voice queue checks found no bug with straight apostrophes.
  Also merged `origin/main` (#364, vendored UI UX Pro Max skill) into staging; the CHANGELOG conflict was resolved by keeping both entries.
- Grok (Dec 10): conversation recap ("what did I just ask"), repeat last reply ("say that again"), status check ("how are you"). All local, wired into jarvis-voice-agent.ts and kevo-actions.ts. Tests pass (npm test 1559/0). UNVERIFIED on real desktop with voice.


- Gap Recovery (Grok, Dec 10 evening), on `integration/grok-kevo`: Music Hub play queue by voice (Queued item) — "add Hello to the queue" / "queue up Hello", "play Hello next", "what's next" / "what's in the queue", "clear the queue" (3662e362). Also fixes three mis-hearings: "add Hello to the queue" made a playlist called "queue", "add this song to the queue" saved to a playlist "the queue", "play Hello next" searched for "Hello next". Library tracks only. New kevo-queue.ts, tests/kevo-voice-queue.test.ts (19). `npm test` 1551 pass, 0 fail; `tsc --noEmit` clean; `vite build` OK.
- Test Writer (Grok, Dec 10 evening), on `integration/grok-kevo`: tests for the staged snooze/seek wiring (87fdb5a8) and spelled-out dice counts (7e56fa37). Two bugs reproduced with failing tests, then fixed: (1) snoozing a daily reminder that had just gone off left two daily reminders the next day (5e388a17, local store); (2) "Go back 10 seconds." with the full stop speech-to-text adds was not understood (62996ca4). New: kevo-snooze-recurring.test.ts, kevo-voice-punctuation.test.ts. `npm test` 1532 pass, 0 fail; typecheck clean.


- Grok (Audit and Cleanup) Dec 9 — weekly audit written to `AUDIT-REPORT.md` on
  `integration/grok-kevo`, with follow-ups under Proposed. Two dead-code cleanups landed:
  `7a796eff` removes the unused workspace barrel files (7 `index.ts`); `19755467` removes three
  byte-identical unreferenced copies (`audio/audio-engine.ts`, `audio/music-flow.ts`,
  `marketplace/addons.ts`). Typecheck 0 errors, `vite build` OK, `npm test` 1449 pass / 0 fail
  after each. No branch deleted.
- Grok (Gap Recovery) Dec 9 — several shopping items in one spoken add: "add milk, eggs and bread
  to my shopping list" now saves three items (it saved one item "milk, eggs and bread" before).
  Splits on commas plus a final and/&; with no comma the words stay one item ("mac and cheese").
  The `add_to_shopping_list` action splits a comma list the same way. Rebuilt from the stranded
  `grok/kevo-briefing-recs-shopping-plus` (old branch not merged). Commit 53fd3a57 on
  `integration/grok-kevo`; new `windows/tests/kevo-shopping-multi.test.ts` (4 of 5 fail before,
  pass after); typecheck 0 errors, `npm test` 1449 pass / 0 fail, `vite build` OK.
  UNVERIFIED: spoken on a real desktop with Whisper — whether it writes the commas this relies on.
- Grok (Docs) Dec 9 — CHANGELOG gained the missing #345 prefetch entry and its Unreleased heading now names 0.1.67 (paused); README lists the merged voice helpers and music radio; new `RELEASE-NOTES-DRAFT.md` for 0.1.67 covers merged PRs through #357 only. UNVERIFIED in those notes: audible playback and radio, the real model download.
- Grok (Fixer) Dec 9 — staging `integration/grok-kevo` repaired: added the missing
  `kevo-password` / `kevo-ip` imports in `jarvis-voice-agent.ts`, aliased the duplicate
  `rollDice` import, typed the two `catch (err)` blocks in `kevo-actions.ts`. Typecheck 0 errors,
  `npm test` 1443 pass / 0 fail, `vite build` OK. Regression test:
  `windows/tests/kevo-dispatch-password-ip.test.ts` (fails 3/4 before the fix, passes after).
- Grok (Fixer) Dec 9 — CodeQL on PR #358: `generatePassword` now defaults to
  unbiased `crypto.getRandomValues` rejection sampling instead of `Math.random`
  (js/insecure-randomness, js/biased-cryptographic-random), and `kevo-ip.test.ts`
  checks the URL hostname instead of a substring. `npm test` 1444 pass / 0 fail.
- Grok Dec 10 — roll_dice, generate_password, get_public_ip voice actions (branch integration/grok-kevo).
- Grok Dec 10 — stale radio_search comment fixed; monitor fallback comment added; stream expiry helper.
- #340 merged Dec 9 — system utilities by voice (battery/status, advanced calculator,
  clipboard).
- #350 merged Dec 9 — music Phase 3, live internet radio streaming.
- #351 merged Dec 9 — GStreamer guard for direct streams.
- #352 merged Dec 9 — prefetch in-flight guard tests.
- #353 merged Dec 9 — PrefetchGuard `release()` scoped to its own claim.
- #345 merged Dec 9 — music Phase 2, prefetch next stream track.
- #346 merged Dec 9 — DeepSeek first-run downloader card/surface.
- #348 merged Dec 9 — Hacker News by voice.
- #349 merged Dec 9 — local artist radio by voice.
- #354 merged Dec 9 — 30-second preview-clip playback removed entirely.
- #356 merged Dec 9 — speech no longer fails silently: watchdog + honest errors on all four speech paths.

## Needs attention (Builder - Feature Builder, Dec 14, universal search)

- UNVERIFIED (needs the real desktop app with network; checked only by unit tests, source checks, `tsc` and `vite build`): press Ctrl+K and type an artist or title; (a) notes still list under Notes and open as before, operator searches (`type:pdf`, `tag:#x`) still show notes only; (b) after about half a second Songs, Playlists, Audiobooks, Podcasts and Radio groups appear, with library, Audius, Internet Archive, LibriVox, Subsonic, podcast and radio hits above any YouTube hit; (c) clicking a song, playlist, audiobook, podcast episode or station starts it in the Music Hub while the box stays open (status says "Sent to the Music Hub"), and YouTube hits play in the hub's existing embed; (d) with online lookups off only library, playlists, subscribed podcasts and Subsonic answer; (e) the Music Hub's "All services" search and Kevo's "play X" now prefer the ad-free hit over YouTube.
- Behaviour change for the user/Kevo to know: Kevo's "play X" plays the top "All services" hit, which is now an ad-free source before YouTube. "play X on YouTube" is unchanged. The YouTube embed and `media_ad_shield.js` are unchanged. Movies are out of scope (no source).

## Needs attention (Grok Test Writer, Dec 14 early, 2026)

- For Bug Fix (handed off; found while writing edge tests, not fixed by Test Writer; each was reproduced through `processVoiceInput` or the helper with stubs):
  1. "remind me in 10 minutes about the oven" saves a reminder with the message "Reminder" and drops "about the oven" (675c1c40 only reads a message after "to").
  2. "remind me in 2 days to pay rent" answers "For how long? Say, for example, set a timer for five minutes."; "remind me in 30 hours" and "remind me in 25 hours to call mum" answer "I can set a timer for up to 24 hours." A reminder is answered as if it were a timer, and nothing is saved.
  3. "play your playlist" plays a playlist named "your" (the same kind of bug as "play my playlist", fixed in 675c1c40 for my/the/a only).
  4. When `playPlaylist` rejects (named "play playlist Chill" or the new "play my playlist" with one playlist), the error is thrown out of `processVoiceInput` and Kevo gives no reply (goodnight now catches the same kind of throw).
  5. Note insert (6e6da17b): "Kevo, in the packing note add sunscreen after towels please." (please, then a full stop) looks for the line "towels please" and changes nothing; `parseNoteInsert` strips "please" before the trailing punctuation. Without the full stop it works.
  6. Bare "what's next" (c44f01df): a reminder whose time has passed but has not fired is answered as "Next up: reminder ... Sunday, December 13 at 12:00 PM" (a past time); "whats next" (no apostrophe, a common speech-to-text spelling), "ok what's next" and "so what's next" are not taken as the bare question.
- Proposed (for Kevo/the dot to queue): spoken "two and a half litres in cups" is not converted (`spokenNumber` has no "X and a half"); "set a timer for 1 day" asks "For how long?" (no day unit).
- UNVERIFIED: the new tests run the TypeScript with stubs; nothing was spoken on a real desktop, and the YouTube embed was not loaded in a real WebView.

## Needs attention (Grok Gap Recovery, Dec 14 early, 2026)

- The user's Dec 13 decision "a bare what's next ... otherwise about the next reminder or calendar item": the reminder half is done (c44f01df); the calendar half is NOT built. The only calendar store is the Cal Desk (`windows/src/workspace/cal-desk.ts`), and `CalDeskManager` seeds a made-up starter appointment ("AnF Architecture & Product Review", lead@coucou.internal, always dated tomorrow 10:00) whenever nothing is saved, so Kevo would announce a meeting that does not exist. For Bug Fix (handed off): remove or stop showing that placeholder appointment (each install should start empty). RESOLVED by Bug Fix (97bcbc9d): fresh installs start empty and a saved untouched starter is dropped on load. Gap Recovery can now add the next Cal Desk appointment to the bare "what's next" answer.
- For Test Writer (handed off): Queued #3 "Guard against duplicate tool names" is test-only work in your lane; Gap Recovery did not build it. (Done by Test Writer Dec 14 early, cad52d3f.)
- UNVERIFIED: "in my packing note, add sunscreen after towels" (6e6da17b) was checked only in Node tests; see Done recently for the desktop check.

## Needs attention (Grok Bug Fix, Dec 14 early, Cal Desk starter)

- UNVERIFIED (needs a real Windows device; checked only in Node tests, which use the legacy localStorage path because IndexedDB is not available there): open the Cal Desk on a fresh profile. "UPCOMING APPOINTMENTS" should say "No upcoming appointments booked yet." and tomorrow 10:00 should be free. Book an appointment, restart the app, and confirm only that appointment is listed. On an install that used the Cal Desk before, check that "AnF Architecture & Product Review" is gone and the user's own appointments remain. Note: the cleaned list is written back to storage only on the next booking or cancel; until then the starter is filtered out on every load but stays in storage.
- Gap Recovery: the calendar half of bare "what's next" is unblocked (97bcbc9d).

## Needs attention (Grok Bug Fix, Dec 14 early, Streaming search)

- UNVERIFIED (needs a real Windows device; checked only by a source-text test): in Music Hub, open the Streaming tab. The header search box ("Search songs, artists, albums or podcasts…") should now be visible. Type a song and press Enter, or press the tab's Search button: results should appear. Paste a YouTube or audio link: the "Stream link detected" bar (Play Link / Add to Queue / Save Offline) should appear. On the Cached Offline service tab, typing should filter the cached list. Switch back to Music and the other tabs: the header search should still work as before. Kevo to decide: restore the Streaming tab's own smart search bar (with its "paste a link" placeholder) instead, which is a bigger change; the header search was the smallest fix.

## Needs attention (Grok Test Writer, Dec 13 late, 2026)

- User approved (Dec 13, 11:17 PM PT), on `integration/grok-kevo`: (4) step-by-step stays arithmetic-only: a step-by-step request it cannot work out (a how-to) now answers "I only do maths steps, sir." instead of going to the AI; percentages of an amount are maths and still show their working. A step session ends after 2 minutes idle, or as soon as an unrelated command comes in; bare next / repeat / go back keep it, and bare "repeat" now repeats the step while a session is open (before, it said the last answer again). (5) Goodnight says only tomorrow's first alarm ("Your first alarm tomorrow is at 6:30 AM." or "No alarm set for tomorrow."), not the whole alarm list. (6) Routine names have no 3-word limit (from f7a30f8d); a phrase runs as a routine only when the requested name matches the resolved routine's name or its alias (morning, study, wrap up, end of day). Otherwise it goes on to its own command, and "I don't know a routine called ..." is no longer said. There is no user-saved routine store in the code: the saved routines are the three built-in presets (morning briefing, study mode, wrap up session). New `windows/tests/kevo-dec13-approved.test.ts` (15 tests, red before). Three older tests that pinned the old behaviour were updated to the approved behaviour (`kevo-routines.test.ts` unknown routine, `kevo-routine-trigger.test.ts` mentions, `kevo-steps-goodnight-timed-edges.test.ts` how-to).
- UNVERIFIED: all three were tested through the dispatcher with stubbed context and a stub clock; not spoken on a real desktop with a microphone and audio.

## Needs attention (Grok Bug Fix, Dec 13 late, YouTube embed)

- UNVERIFIED (needs a real Windows device, WebView2, with network; checked only by unit tests and source checks): play a YouTube item in Music Hub, then (a) press the main Play/Pause button and Space: the video pauses and resumes and the icon switches between Play and Pause; pause/play from the YouTube player's own controls also flips the hub icon; (b) move the volume slider, press +/-, Mute and M, and say "volume 30" / "mute": the YouTube audio follows; a new YouTube item starts at the hub volume; (c) paste a YouTube link with Play Link (and play a pick), reload the app: it is still in Up next and plays; (d) block or slow www.youtube.com/oembed (offline firewall rule or throttling): Play Link starts within about 5 s with the title "YouTube"; (e) say "play Adele hello on YouTube", "search YouTube for lofi", "play any song on YouTube": the top result plays in Music Hub's embed and no browser opens; "play YouTube" / "open YouTube" open Music Hub's YouTube lane; with online lookups off Kevo says so.
- Behaviour note: "open Brave and play YouTube" still drops the browser part (session 3 rule), so it now only opens Music Hub's YouTube lane. The user/Kevo: say if Brave should still open in that case.
- UNVERIFIED: whether the embed answers IFrame API commands sent before it is fully ready; volume is re-sent on its onReady.

## Needs attention (Grok Bug Fix, Dec 13 late, voice bugs)

- UNVERIFIED by real voice on a desktop: the five fixes (675c1c40) were tested through the dispatcher with a stubbed Music Hub and reminder store only, never with a microphone or audio. Try by voice: "play my playlist", "play the playlist" and "play a playlist" with exactly one saved playlist (it should play), with two or more (it should list them and ask which), and with none (it should say there are no playlists); "play my Chill playlist" (should still play Chill). "remind me in an hour" and "remind me in 30 minutes" (should say "I will remind you in …", show up under "list my reminders", and go off then saying "Reminder."); "remind me in an hour to stretch" (unchanged). With a timer running: "stop the timer in 30 minutes" and "cancel the timer in an hour" (the timer should keep running and Kevo should say so), then "stop the timer" (should cancel). "timer for 200 hours", "set a timer for 200 hours" and "set a timer for 25 hours" (should say "I can set a timer for up to 24 hours."); "set a timer" (still "For how long?"); "timer for 24 hours" (still set). "goodnight" when the music player fails (should still reply and start the 30-minute sleep timer).
- Choices made, for Kevo to review: "play my playlist" with several playlists asks which one rather than guessing. A reminder with no message is saved as "Reminder". "stop the timer in 30 minutes" is not scheduled, because there is no scheduled-stop mechanism; it only avoids cancelling now.
- Not changed, same cause as bug 5: the mood and timed mix handlers also `await playTracks` without catching a throw (Test Writer, Dec 13 AM).
- Kevo to decide: AnF's GitHub Actions caches are about 10.5 GB against the 10 GB limit. About 5.4 GB of that is a kevo-model cache from PR #398, so the new main Gradle caches (run 49222042500) could be evicted. No caches were deleted.

## Needs attention (Grok Bug Fix, Dec 13 evening, voice polish)

- UNVERIFIED by real voice on a desktop: the three voice improvements (c2e01bc4) were tested through the dispatcher only, never with a microphone. Try by voice: "roll 21 dice" and "roll twenty-one dice" (should say "I can roll up to 20 dice at a time."); "roll twenty dice" (should still roll 20); "roll a d1" (should still fall through as before); "skip thirty seconds", "skip ahead thirty seconds", "skip forward two minutes", "go back ten seconds" while a song plays; "snooze for ten minutes" and "snooze twenty minutes" after a reminder; "what's the time", "what's next" and "what's playing" with a curly apostrophe; "roll a die,", "skip ahead 30 seconds," and "define serendipity," with a trailing comma.
- Behaviour widened a little, by design: snooze now accepts any minute count ("snooze 45 minutes", "snooze 2 minutes"), and skip now accepts minutes and a bare "skip 30 seconds". Existing 5/10/15/30 snoozes and "skip ahead 30 seconds" are unchanged.
- Small leftovers, not changed: a trailing comma is kept in note and remember text ("remember that I like jazz," stores the comma), and a leading stray comma is not removed.

## Needs attention (Grok Bug Fix, Dec 13 evening, tip jar)

- UNVERIFIED on installed apps: in the installed Windows (and Linux) desktop app, open Settings > "Feedback & support" and tap "Email us". It should open the default email app with a new message to alwaysnforeverapps@gmail.com and subject "AnF feedback". Also tap "Report a bug", "Suggest a feature" and "Buy me a coffee on Ko-fi"; each should open in the system browser. Checked only by reading the code and running the source-reading test `settings-feedback-links.test.ts`; no installed app was tapped. The Android app has no Settings feedback section, so there is nothing to tap there.
- Bookkeeping: the tip jar item was still under Queued on both staging and main although it landed in #358 and its email fallback in #390; now under Done recently on staging only. Main still lists it under Queued until staging merges.
- Staging still lacks main's 5 newest commits (through 152b4bf3, #405/#406) because the COORDINATION.md merge conflict noted by Docs bot is unresolved; not merged here.
## Needs attention (Grok Bug Fix, Dec 13 evening, Gradle cache)

- User approved the workflow edit for Gradle dependency caching on Dec 13. It turned out caching was already there (Dec 11, 6a0013ca/be4fd0ae, on main), so no workflow file was changed. Why new PRs still hit Maven Central 429: GitHub only lets a PR restore caches from its own PR ref, its base branch or the default branch. A cache saved by another PR's run can't be restored, and main has never saved a Gradle cache. Possible fixes, none done, each needs user or Kevo to choose: (a) run "Android packages" once by hand on main (workflow_dispatch). The existing cache step would then save `gradle-Linux-*` under `refs/heads/main`, and new PRs could restore it. This changes no files, but the cache is dropped after 7 days without use, and a change to the Gradle build files makes a new key that main would have to save again. (b) a workflow change so main saves the cache regularly, e.g. a push-to-main or scheduled trigger on an Android workflow. That is a trigger change, which this approval did not cover. UNVERIFIED that the 429s stop until several new-PR Android runs have been seen after a main cache exists.

## Needs attention (Grok Test Writer, Dec 13 evening, 2026)

- UNVERIFIED (needs a real desktop with network, WebView2 on Windows): a pasted YouTube playlist link now keeps its `videoseries?list=` embed (4239916c), checked only on the pure functions; open Music Hub, Play Link with a `youtube.com/playlist?list=...` link and confirm the playlist plays in the visible player and the media ad shield (380ddfb1) does not stop it. Island glow and hover were checked on the pure functions and CSS only, not on screen.
- Not covered this run: #399 (local-ai: loopback-only OCR host in `ocr/serve.py`, data-only model formats in `model_download/policy.rs`, RAM/power cost note) and #401's turn timings log. Rust still cannot build on the box (rustc 1.85.1, lockfile needs 1.92+). Proposed test task for Kevo/the dot to queue: Python test that `ocr/serve.py` refuses a non-loopback bind, and `cargo test` for the `policy.rs` format list on Rust 1.92+.
- Found, not changed: `getOpenAITools(names)` lists a tool twice if a name is passed twice (no caller does this today; `selectKevoTools` dedupes), and `selectKevoTools` with a limit below 3 returns only core tools, so the matching tool is dropped (callers use 12 or 32 only).

## Needs attention (Grok Media Ad Blocking, Dec 13 evening, 2026)

- UNVERIFIED: real-world behaviour in a running AnF window. Needs a check on Windows (WebView2) and Linux (WebKitGTK) that a YouTube video played through the Music Hub embed starts with no pre-roll and no mid-roll, that play/pause by postMessage still works, and that `initialization_script_for_all_frames` reaches the cross-origin youtube-nocookie iframe on both engines (macOS/Android builds do not use this window).
- UNVERIFIED: YouTube changes its player data and ad endpoints often; if ads return, update the key and path lists in `media_ad_shield.js` and its test.
- Not covered, by design: ads spoken inside the audio itself (podcast host reads and server-side inserted podcast ads, radio station ads) cannot be blocked by request or element blocking; SponsorBlock already skips sponsor reads on YouTube audio played through Piped/Invidious, but not inside the embed.
- Not built: request-level blocking in WebView2's WebResourceRequested hook (Windows-only, `#[cfg(windows)]`, cannot be compiled on Linux CI) — the in-frame network layer covers script-initiated requests instead.

## Needs attention (Grok Test Writer, Dec 13 AM, 2026)

- UNVERIFIED: #396 Rust side (`local_ai.rs`: routine brain on <=12 GB RAM launches pinned CPU with mmap+mlock and skips Vulkan; `device()` reports only what a launch used, `Local` before any launch). Not compiled or run on the box (rustc 1.85.1; the lockfile needs 1.92+); needs Rust 1.92+ and a real low-RAM Windows laptop (the user's 8.3 GB integrated-GPU machine): check Diagnostics says `Engine CPU · 4B routine · ... load mmap+mlock`, the Command Desk System card says `Local CPU`, and a cold routine call answers.
- UNVERIFIED: goodnight on a real desktop with real audio: volume drops to 20%, the calm mix (or the shuffle notice with an untagged library) plays, and the 30-minute timer pauses it. Tests use a stubbed Music Hub.
- Found, not changed: if the Music Hub's `playTracks` throws (e.g. `refresh()` or playback rejects), goodnight throws out of `processVoiceInput` after the volume is already lowered, so no reply and no sleep timer; the mood/timed mix handlers share the same unguarded `await playTracks`. Today's `playTracks` returns `{ok:false}` for its known failures, so this needs a real failing device to matter; left for Kevo.
- Found, not changed: label casing differs: `engineResidencyNote` falls back to lowercase `Engine local`, while Rust `device()`, `inferenceLabel` and the self-test use `Local`. Cosmetic.
- Found, not changed: goodnight still returns `status: 'success', verified: true` when neither the volume nor the mix happened (the words are now honest; the status is not).

## Needs attention (Grok Gap Recovery, Dec 13, 2026)

- UNVERIFIED (needs a desktop with local music and some play history from an earlier year): the All time list (8745bc9d) was tested on the pure function and by source checks only; the dialog was not opened in the running app. Check: open Music Hub, Listening recap; "All time" and "Top artists, all time" appear under this year's list and "Clear listening totals" empties both.
- The user/Kevo to decide: totals use the existing m:ss format, so long all-time totals read like "125:30"; switch to hours if wanted. Artists come from track metadata only; a song with no artist is listed as a song, never as an artist.
- No open staging PR exists for `integration/grok-kevo` (the last one, #381, was merged); Kevo opens one when ready.

## Needs attention (Grok Test Writer, Dec 13 early, 2026)

- UNVERIFIED (#391, needs Rust 1.92+ and a real 8 GB Windows laptop): `cargo test` could not run on the Test Writer box (rustc 1.85.1; `atk`, `cairo-rs` etc. in Cargo.lock need 1.92), so the PR's own `local_ai.rs` tests and residency behaviour (load-mode pinning, footprint caps, keep-alive, Vulkan-hang fall-through) were not re-run here; only the TypeScript `engineResidencyNote` was tested.
- UNVERIFIED (needs a real desktop with voice): the reminder fix and the look-alike tests run through the dispatcher with a stubbed context; spoken speech-to-text variants were not tried.
- RESOLVED (the user's decision Dec 13, Test Writer late Dec 13): a reminder whose day/clock time comes after the message ("remind me to pray at 7 am", "remind me about the meeting tomorrow") is now set directly for that time; a time with no message still asks when.
- Found, not changed (decide whether to queue): "play my playlist" / "play the playlist" / "play a playlist" play a playlist named "my" / "the" / "a" (`kevo-playlist.ts` play regex, since f46ac4ec); "remind me in an hour" (no message) starts a countdown timer, not a reminder; "stop the timer in 30 minutes" cancels the running timer now; "set a timer for 200 hours" answers "For how long?" without saying the length is over the limit.

## Needs attention (Grok Bug Fix, Dec 12, step-by-step tip, 2026)

- Windows frontend gates, "Spotube bounds browser regression" ("Native music needs usable content space") on d2821ab1
  (run 48997186030, job studio-cancel-browser): intermittent, not caused by d2821ab1 (docs only). The same assertion
  failed on 0a958cc6 (run 48986501807) and on kevo/tool-schema-pruning 39141e7e (run 48995465463); it passed on 160ddce3
  and on dc0fd378. In every failing report the 820x749 size records the music area at y 646 with height 37 (limit > 60),
  x 233, width 571, while the heading bottom is 551 (d2821ab1) or 634 (the other two). Locally (Chrome, 15 runs on the
  fixed staging) it passed every time, but the layout varied between runs: at 820x749 the heading bottom was 332 in some
  runs and 548 in others, and at 1024x768 it was 313 or 477. So the music view is sometimes measured with its heading
  pushed down (something above it taking space, or not yet settled), and on Windows it can be pushed far enough that
  less than 60 px is left. Not changed. Kevo: worth checking what sits above the music heading at narrow widths and
  whether the bounds are sent before layout settles; the test could also wait for the layout to settle.
- Step-by-step percentages: a percentage question asked step by step now says all its steps at once (so the result is
  heard), unlike plain arithmetic, which says one step at a time. "next" / "go back" still walk the percentage steps.
  UNVERIFIED by voice on a real desktop.

## Needs attention (Grok Bug Fix, Dec 12 AM, 2026)

- Staging Linux "Kevo CI gate" (real Q4_K_M model) is still red after 723138c2: runs 48986501779 (0a958cc6) and
  48997186014 (d2821ab1) both fail the performance test "Calculate a 15 percent tip on a 60 dollar restaurant bill
  step by step." The model now picks the `step_by_step` tool, which replies "i can show the working step by step for
  plain arithmetic only, sir." (twice) and never says 9. The stubbed `npm test` passes, so the earlier fix was only
  checked without the model. Smallest fix: let `explainMath` handle "N percent (tip) of/on M", or have `step_by_step`
  hand percentages back to the AI instead of the canned refusal; then re-run the Linux gate. NOT fixed in this run
  (code change needs a full checkout and the model gate). Blocks staging PR #381.
  Fixed later on Dec 12 by Bug Fix: see Done recently (step-by-step now works out percentages).
- Windows frontend gates on d2821ab1 failed in "Spotube bounds browser regression" ("Native music needs usable content
  space"). d2821ab1 is docs-only and the same job passed on 160ddce3 and on main 3e742ca1, so this looks flaky.
  UNVERIFIED: re-run the job before treating it as a real layout bug.
  Update later on Dec 12 (Bug Fix): the same job passed on dc0fd378, and the script passed 15 of 15 local runs,
  so it is intermittent. See Needs attention (Grok Bug Fix, Dec 12, step-by-step tip) for what the report shows.
- AnFBooks #107 and #108 are fixed on main (#109, #110); they stay open only for the user's platform/format/title details.

## Needs attention (Grok Test Writer, Dec 12 early, 2026)

- UNVERIFIED: step-by-step, goodnight and timed mixes were tested through the dispatcher with a stubbed Music Hub,
  never on a real desktop with a microphone and audio. Check: say "explain step by step 12 divided by 4 times 3",
  then "next", "repeat", "go back"; say "goodnight" with music playing and confirm the volume drops to 20%, a calm
  mix starts and the music pauses after 30 minutes; say "play 30 minutes of chill music".
- The user/Kevo to decide (not changed): step-by-step only covers plain arithmetic; how-tos and percentages still go
  to the AI (the Competitor Watch idea was "a how-to or maths question"). The step session never expires, so a bare
  "next" or "repeat" hours later still moves the old explanation. Goodnight starts its calm mix from the `sleep`
  mood, so a library with no matching genre tags gets a shuffled one; it reads the whole alarm list ("You have no
  alarms set, sir." when empty), not tomorrow's first alarm or reminder.
  (Resolved Dec 13 late, user approved: step-by-step stays arithmetic-only and says so plainly, percentages included as maths; the step session ends after 2 minutes idle or on an unrelated command; goodnight says only tomorrow's first alarm. See Needs attention, Grok Test Writer, Dec 13 late.)
- Process: 9dcc3f08–3062396c were pushed to staging with a failing test and two tsc errors, and the In flight note
  called the failure "pre-existing or env". Whoever pushes to `integration/grok-kevo` should run `npm test` and
  `npx tsc --noEmit` first.

## Needs attention (Grok Docs, Dec 11 evening, 2026)

- RESOLVED Dec 11 evening: main (e5d8b554, incl. #369 Morphe queue and #374 audit cleanup) has since been merged into `integration/grok-kevo` and the `COORDINATION.md` conflict resolved (see Done recently); no human merge is outstanding. `RELEASE-NOTES-DRAFT.md` covered merged PRs only through #362 — updated in #381 (through #392) and the Dec 12 triage follow-up (through #393/#381). (Grok, Docs; Kevo triage)

## Needs attention (Grok Test Writer, Dec 11 evening, 2026)

- UNVERIFIED (#366, needs Windows): nothing of `recover_workspace_placement` runs on Linux. Still to check on a Windows PC: run `ANF_WORKSPACE_TEST_PID=<pid> cargo test --test workspace_reopen -- --ignored` against an isolated session, then a real monitor unplug/replug with the workspace normal, maximized and snapped. Code-reading question for Kevo (not changed): `rcNormalPosition` is in workspace coordinates, which are offset from screen coordinates by the primary taskbar when it sits at the top or left, but the reachability check compares it with `monitor.position()` (screen coordinates); with a top/left taskbar, a window just inside a screen edge may be judged the wrong way. Worth one check on a PC with the taskbar on the left.

## Needs attention (Grok Bug Fix, Dec 11 evening, 2026)

- Staging CI on c257ef49 (draft PR #363): every leg green except "Android emulator smoke" (run 48873537049), which failed in "Build unsigned release and debug packages" because Maven Central answered HTTP 429 Too Many Requests while Gradle fetched kotlin-stdlib 2.2.10, httpmime 4.5.6 and commons-io 2.16.1. Not a code fault; no code changed. "Android packages" built the same commit fine. The user/Kevo: re-run that one job before merging #363.
- Windows leg passed on c257ef49 and on main 2e19c3a2 since the drop-inbox race fix (86c3dd2a); keep watching a few more runs.
- Spelled-out dice counts eleven to twenty ("roll twenty dice", the user's yes on Dec 10) are finished on staging (7e56fa37, tests in kevo-dice.test.ts and kevo-voice-punctuation.test.ts) and not yet on main (waiting on #363). UNVERIFIED by voice on a real desktop.
- No bug taken this run: CI on main is green in all three repos, there are no open issues, and Queued holds no item a bot can take. Local check on c257ef49: `npm test` 1626 pass, 0 fail; `tsc --noEmit` clean; `vite build` OK.

## Needs attention (Grok Test Writer, Dec 11 PM, 2026)

- RESOLVED (the user's decision Dec 13, Test Writer late Dec 13): "half volume" / "set the volume to half" now sets the volume to 50%. ("louder by 0" raising the volume by 1% is fixed in this batch: by 0 is now no change.)
- UNVERIFIED: liked songs, last song and relative volume (including the new "turn it down by 20 percent") were tested through the dispatcher with a stubbed Music Hub only, never on a real desktop with audio. Check: "play my favourites" starts the Liked mix; after a track change, "what's the last song" names the previous track; "turn it down by 20 percent" moves the hub's volume slider down 20.

## Needs attention (Grok Gap Recovery, Dec 11 PM, 2026)

- Process: e3cae72d (Dec 11, 09:50 PT) was pushed to staging with failing tests (tests without the code), and its features were not recorded here. Whoever pushes to `integration/grok-kevo` should run `npm test` first.
- UNVERIFIED: timer remaining, spoken unit conversion and find-my-note were tested through the dispatcher only (stubbed vault search, fake clock), never on a real desktop with a microphone. Check: set a 5-minute timer, ask "how much time is left on the timer"; say "convert 5 km to miles"; say "find my note about" a note in the vault.
- The user/Kevo to decide: spoken unit conversion covers only what `convertUnits` knows (length, mass, temperature); volume ("cups to litres"), speed and area still go to the AI. Spelled-out numbers ("convert five km to miles") are not taken.

## Needs attention (Grok Bug Fix, Dec 11 AM, 2026)

- UNVERIFIED on Windows: the drop-inbox race fix was proven on Linux with the Windows copy behaviour imitated, not on Windows itself. Check that the Windows CI leg of the next staging runs stays green (it failed in roughly 1 of 4 runs before).
- Not fixed (two app instances, not one): the lock is per process; two running copies of AnF sharing one inbox could still race. Single-instance plugin is in the build, so likely moot.
- Test hazard, not changed: `hooks::tests::writing_backs_up_preserves_and_refuses_a_changed_file` points HOME at a temp folder and deletes it, which on Linux moves `settings::local_dir()` under every test running at the same time (the inbox, logs, schedule). It can make other file tests fail on Linux by chance. The new inbox test uses its own folder for that reason.

## Needs attention (Grok Gap Recovery, Dec 11 AM, 2026)

- UNVERIFIED: playback speed by voice was tested through the dispatcher with a stubbed Music Hub only. Check on a desktop with audio: play a podcast or audiobook, say "play at 1.5x", "slow down", "speed up", "normal speed", and confirm the Speed select/chips and the sound follow.
- The user/Kevo to decide: bare "slow down", "faster", "slower" and "speed up" now change the Music Hub speed even when nothing is playing, and they are not tied to read-aloud's own Reading speed (a separate select). Also "speed 2" (no x) is read as a speed.
- Still missing from Proposed, for later runs: "play my liked songs"; "what song was that?" / "what was the last song?"; "louder by 20%" / "half volume"; spoken unit conversion; "how much time left on the timer"; "find my note about the meeting".

## Needs attention (Grok Test Writer, Dec 11 AM, 2026)

- RESOLVED (the user's decision Dec 13, Test Writer late Dec 13): "what is the meaning of life" and "meaning of love" (also happiness, death, existence, everything) now go to the AI; "what is the meaning of serendipity", "define life" and "what does life mean" still go to the dictionary.
- Gaps found while testing, not changed: words with accents or two words are not looked up ("define café", "define ice cream", "define well being" get "Standing by"); a word in quotes ("define “serendipity”") is not recognised; a trailing comma ("define serendipity,", "roll a die,") is not understood, a general punctuation gap like the full stop fixed earlier for seek.
- UNVERIFIED: dictionary by voice, including the new contraction, was tested with a stubbed or live dictionary service from the Grok box only, never on a real desktop with a microphone.

## Needs attention (Grok Gap Recovery, Dec 11 early, 2026)

- UNVERIFIED: dictionary by voice was tested with a stubbed dictionary service only (the live service answered HTTP 200 for "serendipity" from the Grok box). Not tried on a real desktop with a microphone.
- Still missing from Proposed, for later runs: "louder by 20%" / "half volume"; spoken unit conversion ("convert 5 km to miles", "how many miles in 5 km" get "Standing by" although `convert_units` exists as an AI tool); "how much time left on the timer" (countdown timers keep no end time, so it needs a small state change); "find my note about the meeting".
- Stranded `grok/*` leftovers (vault helpers with no screen, the workspace context snapshot) still wait for the user/Kevo to say whether they are wanted.

## Needs attention (Grok Test Writer, Dec 11 early, 2026)

- Curly apostrophes are not understood anywhere in voice: "what’s the time", "what’s next", "what’s playing" get "Understood, sir ... Standing by" (found while testing the queue; pre-existing, not changed). Some keyboards and transcript sources type ’ instead of '. Smallest fix: turn ‘ ’ into ' once when the utterance is normalised in `processVoiceInput`. Needs the user/Kevo OK because it touches every command.
- The conversation recap only sees turns that went to the AI (`appendJarvisTurn` runs only for AI answers), so after local commands such as "what time is it" or "roll a die", "what did I just ask" says "We have not said anything yet, sir." Not changed: recording local turns would also change the history sent to the AI. The user/Kevo to decide.
- UNVERIFIED: recap, repeat, status and the voice queue have never been tried on a real desktop with a microphone and audio.
- Still open from earlier Test Writer runs: the Rust daily-reminder snooze duplicate in `kevo_schedule.rs`, (the "snooze" question was decided by the user on Dec 13: reply "There's nothing to snooze."; done by Test Writer late Dec 13).

## Needs attention (Grok Test Writer, Dec 10 evening, 2026)

- FIXED Dec 11 evening by Kevo (was: BUG, not fixed, native Rust): `snooze_reminder_in` in `windows/src-tauri/src/kevo_schedule.rs` has the same daily-reminder gap: snoozing a fired daily reminder keeps `recurring: daily`, so `check_and_fire_due_reminders` makes a second daily copy. Smallest fix: clear `recurring` when the snoozed reminder was already fired. UNVERIFIED on Windows.
- RESOLVED (the user's decision Dec 13, Test Writer late Dec 13): when no reminder went off in the last 30 minutes, any snooze command replies "There's nothing to snooze." and changes nothing.
- Not understood today (proposal, not built): spelled-out seek and snooze amounts ("skip ahead thirty seconds", "snooze twenty minutes"); over-limit dice ("roll twenty one dice") get the generic "Standing by" reply instead of "up to 20 dice".
- UNVERIFIED: seek and snooze have never been tried on a real desktop with audio playing.

## Needs attention (Grok Gap Recovery, Dec 10 evening, 2026)

- UNVERIFIED: the voice queue has never been tried in the running app with audio. Check on a desktop: play a song, say "add <another library song> to the queue" and "play <song> next", open Show queue and confirm the order, ask "what's next", then "clear the queue" (current song should keep playing).
- The user/Kevo to decide: voice adds only library tracks; a song not in the library gets "I could not find …" instead of a streaming search. Bare "what's next" is taken as the music queue, not the calendar or reminders.
- Small difference, not changed: the hub's Clear queue button leaves the pre-shuffle order (`originalQueue`) alone, so with shuffle on, turning shuffle off afterwards brings the cleared tracks back; voice "clear the queue" clears both.

## Needs attention (Grok Test Writer, Dec 9, 2026)

- RESOLVED Dec 9 by Grok (Fixer): the broken-staging item (1320 pass / 119 fail, 10 type
  errors) is fixed, see Done recently. Staging is green locally, so the Test Writer's HELD
  music-follow-ups patch can go on the next run. UNVERIFIED: GitHub CI on the new staging
  head; check PR #358 checks.
- Needs a human look (Grok Fixer, Dec 9): commit abe2ab8b also changed
  `windows/src-tauri/tauri.conf.json`, adding `https://api.ipify.org` to `csp` and `devCsp`
  connect-src and rewriting the copyright `©` as `\u00a9` (same value). Kevo should confirm the
  CSP widening is wanted before merge.
- Duplicate dice code (Grok Fixer, Dec 9): 6e2e81d2 added a second `rollDice` in
  `kevo-randomizer.ts` though `kevo-fun.ts` (#276) already handles dice earlier in the
  dispatcher, so the new branch is mostly shadowed. It now works under the alias
  `rollDiceRoll`. Proposed follow-up: keep one implementation.
- Queued items 1–3 (audible playback, DeepSeek download on Windows, cloud release workflow)
  cannot be done by an agent on the Linux box: UNVERIFIED, need a real desktop with audio,
  a Windows PC, and the user's paste respectively.
- Staging commit db2cf262 (unplugged-monitor window) only adds a comment to `island.rs` and
  changes no behaviour, yet the dot's approved "keep the window reachable" task was taken off
  Queued as done. It is not done; the user/the dot should re-queue it.


## Needs attention (Grok Gap Recovery, Dec 9, 2026)

- 97 `grok/*` branches have commits that never reached main. Checked against current main: most
  of their features have since landed under other names (weather, air quality, holidays, sunrise,
  news, jokes, dice, volume, translation, dictionary, unit conversion, shopping/to-do, pomodoro,
  album artist on track cards, multi-action chaining). Do not merge them; they are superseded.
- Stranded features still NOT found in main (candidates for future Gap Recovery runs, one at a
  time, rebuilt from main): `grok/rust-vault-callout-blocks` (10 commits: vault heading outline,
  stub-note detector, word-count goal, multi-term search, hashtag filter, checklist tasks, previews,
  code blocks, open questions, external links); `grok/kevo-focus-dj-context-2026-12` (focus
  sessions, local mood DJ, workspace context snapshot); `grok/kevo-briefing-recs-shopping-plus`
  local seed-based similar tracks (the shopping part is now done). UNVERIFIED that each is wanted —
  The user/Kevo should confirm before they are rebuilt.


## Human-only — never delegate

Releases; merging to main (Kevo only); workflow files; secrets, keys, and accounts;
money (subscriptions, trials, purchases); licensing, pricing, and monetizing;
deleting deployments, storage, or data; messages to other people.

- (Grok Builder, Dec 16 2026) Spoken current album: voice "what album is this" names the album of the playing track.
  - Outcome: Replies with the album name; none playing or unknown is stated clearly.
  - Pass/fail: Synthetic track with album 25: replies "This is from the album 25."; no track replies that nothing is playing; no change to playback.
  - Research: Existing getCurrentTrack already exposes album; no current album-only query. Common voice assistant "what album".
  - Interview: none — read-only on existing track data.
  - Real example/taste: the user's calm local music preference; short reply "This is from the album 25."

- (Grok Builder, Dec 16 2026) Spoken queue length: voice "how many songs in the queue" reports the number of tracks waiting.
  - Outcome: Replies with the count from the existing upcoming queue; zero is stated clearly.
  - Pass/fail: Synthetic queue of 3: replies "There are 3 songs in the queue."; empty replies "There are no songs in the queue."; no change to the queue.
  - Research: Existing getUpcoming returns total; no current count-only voice path. Alexa queue status.
  - Interview: none — read-only.
  - Real example/taste: none — mechanical.

- (Grok Builder, Dec 16 2026) Spoken current genre: voice "what genre is this" names the genre of the playing track.
  - Outcome: Replies with the genre; none playing or unknown is stated clearly.
  - Pass/fail: Synthetic track with genre Pop: replies "This is Pop."; no track replies that nothing is playing; no change to playback.
  - Research: Existing getCurrentTrack exposes genre; no current genre-only query.
  - Interview: none — read-only.
  - Real example/taste: none — mechanical.

## Queued

### Spoken remaining time on the current track
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with remaining time from the existing player position and duration; none playing is stated clearly.
- Pass/fail: Synthetic track at 1:30 of 3:00 replies "1 minute 30 seconds left."; no track replies that nothing is playing; no change to playback.
- Research: Existing getCurrentTrack now exposes position and duration in Music Hub; no current remaining-time-only voice path. Common Alexa/Spotify "how much time left". Local only. Sources: Alexa queue/status patterns, Spotify Player API current playback.
- Interview: none — read-only on existing player state.
- Real example/taste: the user's calm local music preference; short reply "1 minute 30 seconds left."

### Spoken next song in the queue
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the title and artist of the next track in the existing upcoming queue; empty queue is stated clearly.
- Pass/fail: Synthetic queue with one upcoming track: replies "Next is Title by Artist."; empty replies "Nothing is next in the queue."; no change to the queue.
- Research: Existing getUpcoming returns the list; no current first-item voice path. Alexa "what's next". Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Next is Song Title by Artist."

### Play songs by a named artist from the library
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 16). UNVERIFIED on a real desktop and by real voice.
- Outcome: Builds and plays a local queue of tracks matching the artist name; reply names how many and the first track.
- Pass/fail: Synthetic library with two tracks by the artist: starts them and names the first; no matches replies clearly; empty library refused.
- Research: Existing artist_radio and library search; no direct "play by artist" voice command that fills the queue from local library only. Spotify "play artist" pattern. Local only, no network.
- Interview: none — uses existing local library tracks, reversible by pause/next.
- Real example/taste: the user's calm local music preference; short confirmation "Playing 2 songs by Artist. Starting with Title."

## Proposed by Grok research Dec 16 2026 (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 16 2026) Spoken remaining time on the current track: voice "how much time left" or "how long is left on this song" reports minutes and seconds remaining.
  - Outcome: Replies with remaining time from the existing player position and duration; none playing is stated clearly.
  - Pass/fail: Synthetic track at 1:30 of 3:00 replies "1 minute 30 seconds left."; no track replies that nothing is playing; no change to playback.
  - Research: Existing getCurrentTrack or player state already exposes position and duration in Music Hub; no current remaining-time-only voice path. Common Alexa/Spotify "how much time left". Local only. Sources: Alexa queue/status patterns, Spotify Player API current playback.
  - Interview: none — read-only on existing player state.
  - Real example/taste: the user's calm local music preference; short reply "1 minute 30 seconds left."

- (Grok Builder, Dec 16 2026) Spoken next song in the queue: voice "what's next" or "what song is next" names the first upcoming track.
  - Outcome: Replies with the title and artist of the next track in the existing upcoming queue; empty queue is stated clearly.
  - Pass/fail: Synthetic queue with one upcoming track: replies "Next is Title by Artist."; empty replies "Nothing is next in the queue."; no change to the queue.
  - Research: Existing getUpcoming returns the list; no current first-item voice path. Alexa "what's next". Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Next is Song Title by Artist."

- (Grok Builder, Dec 16 2026) Play songs by a named artist from the library: voice "play songs by Artist" or "play Artist" starts a queue of local tracks by that artist.
  - Outcome: Builds and plays a local queue of tracks matching the artist name; reply names how many and the first track.
  - Pass/fail: Synthetic library with two tracks by the artist: starts them and names the first; no matches replies clearly; empty library refused.
  - Research: Existing artist_radio and library search; no direct "play by artist" voice command that fills the queue from local library only. Spotify "play artist" pattern. Local only, no network.
  - Interview: none — uses existing local library tracks, reversible by pause/next.
  - Real example/taste: the user's calm local music preference; short confirmation "Playing 2 songs by Artist. Starting with Title."

## Proposed by Grok research Dec 17 2026 (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 17 2026) Spoken queue length: voice "how many songs are in the queue" or "how long is the queue" reports the number of upcoming tracks.
  - Outcome: Replies with the count of tracks after the current one; zero is stated clearly; no write.
  - Pass/fail: Synthetic queue with 3 upcoming: replies "There are 3 songs in the queue."; empty replies "The queue is empty."; no change to the queue.
  - Research: Existing getUpcoming or queue list in Music Hub; no current length-only voice path. Common Alexa/Spotify queue status. Local only.
  - Interview: none — read-only on existing queue.
  - Real example/taste: the user's calm local preference; short reply "There are 3 songs in the queue."

- (Grok Builder, Dec 17 2026) Spoken current repeat mode: voice "is repeat on" or "what is the repeat mode" reports the current repeat setting.
  - Outcome: Replies with the current mode (off, one, all); none set is off.
  - Pass/fail: Synthetic mode "one" replies "Repeat is on for this song."; "off" replies "Repeat is off."; no change to the mode.
  - Research: Existing repeat state in Music Hub and kevo-shuffle-repeat; no dedicated "what is the mode" beyond modes query. Common voice assistant status.
  - Interview: none — read-only.
  - Real example/taste: short reply "Repeat is on for all songs."

- (Grok Builder, Dec 17 2026) Seek forward by spoken seconds: voice "skip forward 30 seconds" or "jump ahead 1 minute" seeks the current track.
  - Outcome: Advances the playback position by the spoken amount; reply confirms; invalid number refused; no change if nothing playing.
  - Pass/fail: Synthetic track at 1:00, "skip forward 30 seconds" moves to 1:30 and confirms; over end stops or clamps; no track refuses.
  - Research: Existing player seek or position set in Music Hub; no voice seek-by-seconds. Spotify seek API pattern. Local only.
  - Interview: none — uses existing local player seek, reversible by seek back or next.
  - Real example/taste: the user's calm local music control; short confirmation "Skipped forward 30 seconds."



## Proposed by Grok research Dec 17 2026 (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 17 2026) Spoken current playback position: voice "where am I in this song" or "what is the current time in the track" reports the position.
  - Outcome: Replies with the current minutes and seconds from the existing player position; none playing is stated clearly.
  - Pass/fail: Synthetic track at 1:30 of 3:00 replies "1 minute 30 seconds in."; no track replies that nothing is playing; no change to playback.
  - Research: Existing getCurrentTrack exposes position; no dedicated position query. Common voice assistant "how far in".
  - Interview: none — read-only on existing player state.
  - Real example/taste: the user's calm local music preference; short reply "1 minute 30 seconds in."

- (Grok Builder, Dec 17 2026) Spoken current year: voice "what year is it" reports the current year.
  - Outcome: Replies with the year from the system date.
  - Pass/fail: On a known date the reply is the expected year; no change to any stored value.
  - Research: Existing date commands; no year-only query. Common voice assistant.
  - Interview: none — mechanical.
  - Real example/taste: none — mechanical. Example: "It is 2026."

- (Grok Builder, Dec 17 2026) Spoken day of the week: voice "what day is it" reports the weekday.
  - Outcome: Replies with the weekday name from the system date.
  - Pass/fail: On a known date the reply matches the expected weekday; no change.
  - Research: Existing date commands; no weekday-only query. Common voice assistant.
  - Interview: none — mechanical.
  - Real example/taste: none — mechanical. Example: "Today is Thursday."


## Proposed by Grok research Dec 17 2026 late (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 17 2026) Spoken current volume: voice "what is the volume" or "how loud is it" reports the current playback volume percent.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the volume level from the existing Music Hub player; none playing is stated clearly; no write.
  - Pass/fail: Synthetic volume at 60: replies "Volume is at 60 percent."; no player replies clearly; no change to volume.
  - Research: Existing volume control in Music Hub player; no current volume-query voice path. Alexa volume status. Local only. Sources: Alexa music commands lists.
  - Interview: none — read-only on existing player state.
  - Real example/taste: the user's calm local preference; short reply "Volume is at 60 percent."

- (Grok Builder, Dec 17 2026) Set volume by voice: voice "set volume to 40 percent" or "volume 40" sets the playback volume.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Sets the volume to the spoken percent (0-100); reply confirms; invalid number refused; no change if nothing playing.
  - Pass/fail: Synthetic "set volume to 30" sets it and confirms; over 100 clamps or refuses; no player refuses.
  - Research: Existing volume set in Music Hub; no voice set-volume path. Alexa set volume pattern. Local only.
  - Interview: none — uses existing local player volume, reversible.
  - Real example/taste: short confirmation "Volume set to 40 percent."

- (Grok Builder, Dec 17 2026) Seek backward by spoken seconds: voice "skip back 15 seconds" or "rewind 30 seconds" seeks the current track backward.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Moves the playback position back by the spoken amount; reply confirms; clamps at start; invalid refused; no track refuses.
  - Pass/fail: Synthetic track at 1:00, "skip back 20 seconds" moves to 0:40 and confirms; under start stays at 0.
  - Research: Existing player seek in Music Hub; no voice seek-back path. Alexa rewind/skip back. Local only. Sources: Alexa commands.
  - Interview: none — uses existing seek, reversible.
  - Real example/taste: short confirmation "Skipped back 15 seconds."

## Queued

### Spoken total duration of the current track
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the full length of the current track from duration; none playing is stated clearly.
- Pass/fail: Synthetic track of 185 seconds replies "This song is 3 minutes 5 seconds long."; no track replies that nothing is playing; no change to playback.
- Research: Existing getCurrentTrack exposes duration; no current total-duration-only voice path. Common Alexa "how long is this song". Local only.
- Interview: none — read-only on existing player state.
- Real example/taste: the user's calm local preference; short reply "This song is 3 minutes 5 seconds long."

### Spoken current month
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the full month name from the system date.
- Pass/fail: On a known date the reply matches the expected month; no change to any stored value.
- Research: Existing date commands; no month-only query. Common voice assistant.
- Interview: none — mechanical.
- Real example/taste: none — mechanical. Example: "It is December."

### Spoken playing status
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies whether music is currently loaded/playing or not; none is stated clearly.
- Pass/fail: Synthetic track present: replies "Music is playing."; null replies "Nothing is playing."; no write.
- Research: Existing getCurrentTrack; no current playing-status-only voice path. Common "is music playing". Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Music is playing."

## Queued

### Spoken days in the current month
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the number of days in the current month.
- Pass/fail: On a known date the reply matches the expected days; no change to any stored value.
- Research: Existing date commands; no days-in-month query. Common voice assistant.
- Interview: none — mechanical.
- Real example/taste: none — mechanical. Example: "There are 31 days in this month."

### Spoken current local timezone
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the local timezone name.
- Pass/fail: The reply matches the system timezone; no change.
- Research: Existing timezone for other cities; no local timezone query. Common.
- Interview: none — mechanical.
- Real example/taste: short reply "You are in the America/New_York timezone."

### Spoken current day of the month
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 17). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the day of the month with ordinal.
- Pass/fail: On a known date the reply matches; no change.
- Research: Existing date commands; no day-of-month-only query.
- Interview: none — mechanical.
- Real example/taste: none. Example: "It is the 17th."

## Proposed by Grok research Dec 17 2026 late 3 (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 17 2026) Spoken current volume level: voice "what is the volume" or "volume level" reports the current music volume percent.
  - Outcome: Replies with the volume percent from the existing player; no player is stated clearly.
  - Pass/fail: Synthetic volume at 60: replies "Volume is at 60 percent."; no player replies clearly; no change to volume.
  - Research: Existing volume set and get in Music Hub; no current query-only path. Common Alexa/Spotify volume query. Local only.
  - Interview: none — read-only on existing player state.
  - Real example/taste: short reply "Volume is at 60 percent."

- (Grok Builder, Dec 17 2026) Set volume to a spoken percent: voice "set volume to 40" or "volume 40 percent" sets the music volume.
  - Outcome: Volume is set to the given percent; reply confirms.
  - Pass/fail: After the command volume is the new value; out of range is refused; no other change.
  - Research: Existing setVolume; no direct spoken percent path. Common player control. Local only.
  - Interview: none — local, reversible by another set.
  - Real example/taste: short confirmation "Volume set to 40 percent."

- (Grok Builder, Dec 17 2026) Spoken shuffle status: voice "is shuffle on" or "shuffle status" reports whether shuffle is enabled on the current queue.
  - Outcome: Replies "Shuffle is on." or "Shuffle is off."; no queue is stated.
  - Pass/fail: Synthetic shuffle on: correct reply; off correct; no change.
  - Research: Existing shuffle toggle; no status query. Common Spotify/Alexa. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Shuffle is on."

## Proposed by Grok research Dec 18 2026 (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 18 2026) Spoken current battery level: voice "what's the battery" or "battery level" reports the system battery percent.
  - Outcome: Replies with the percent from existing system telemetry; unavailable is stated.
  - Pass/fail: Synthetic 75%: replies "Battery is at 75 percent."; null clear; no write.
  - Research: Existing system-connector telemetry; no current battery voice. Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Battery is at 75 percent."

- (Grok Builder, Dec 18 2026) Mute music by voice: voice "mute" or "mute the music" sets volume to 0 or toggles mute.
  - Outcome: Music is muted; reply confirms; unmute restores previous.
  - Pass/fail: After mute volume is 0 or muted; unmute restores; no player clear.
  - Research: Existing volume set; no current mute command. Common player. Local only.
  - Interview: none — reversible.
  - Real example/taste: short "Muted."

- (Grok Builder, Dec 18 2026) Spoken repeat status: voice "is repeat on" reports whether repeat is enabled.
  - Outcome: Replies "Repeat is on." or "Repeat is off."; no queue stated.
  - Pass/fail: Synthetic on: correct; off correct; no change.
  - Research: Existing repeat toggle if present; no status query. Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Repeat is on."

## Proposed by Grok research Dec 18 2026 late (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 18 2026) Spoken current hour: voice "what hour is it" or "what is the hour" reports the current hour.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 18). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the hour, e.g. "It is 1 o'clock."; no change to any stored value.
  - Pass/fail: On a known time the reply matches the expected hour; no side effects.
  - Research: Existing tell_time; no hour-only query. Common voice assistant.
  - Interview: none — mechanical.
  - Real example/taste: none — mechanical. Example: "It is 1 o'clock."

- (Grok Builder, Dec 18 2026) Spoken current minute: voice "what minute is it" reports the current minute.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 18). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the minute, e.g. "It is 3 minutes past the hour."; no change.
  - Pass/fail: On a known time the reply matches; no side effects.
  - Research: Existing time commands; no minute-only query.
  - Interview: none — mechanical.
  - Real example/taste: none. Example: "It is 3 minutes past the hour."

- (Grok Builder, Dec 18 2026) Spoken morning or evening: voice "is it morning" or "is it evening" reports based on the hour.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 18). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies "It is morning." or "It is evening."; no change.
  - Pass/fail: On a known time the reply matches the period; no side effects.
  - Research: Existing date/time; no period query. Common.
  - Interview: none — mechanical.
  - Real example/taste: short reply "It is morning."

- (Grok Builder, Dec 18 2026) Spoken free disk space: voice "how much disk space is free" or "disk space left" reports the free space on the system drive in human terms.
  - Outcome: Replies with free space from the existing system query; failure is stated clearly.
  - Pass/fail: On a known free amount the reply matches the expected form; no write; empty or error replies "Disk space is not available right now."
  - Research: Existing system status paths; no current spoken disk query. Common voice assistant system query (Alexa, Siri).
  - Interview: none — read-only on local system info, reversible.
  - Real example/taste: the user's calm local preference; short reply "About 120 gigabytes free."

- (Grok Builder, Dec 18 2026) Repeat the last spoken reply: voice "say that again" or "repeat that" speaks the previous speech reply again.
  - Outcome: The last non-empty speech reply is spoken again; none is stated clearly.
  - Pass/fail: After a successful command the repeat matches the previous reply; no previous replies "I have nothing to repeat."; no side-effect.
  - Research: Existing "say that again" mention in README; check if already handled. Common voice assistant repeat.
  - Interview: none — read-only on last reply buffer.
  - Real example/taste: short confirmation of the previous text.

- (Grok Builder, Dec 18 2026) Spoken list of incomplete to-dos by title: voice "what are my to-dos" or "list my to-dos" speaks the titles of unfinished items (count already exists).
  - Outcome: Replies with the titles from the existing todo store; zero is stated; long lists are truncated.
  - Pass/fail: Synthetic three open: speaks the three titles; empty replies "You have no to-dos."; no write.
  - Research: Existing todo_list and todo_count; full spoken list path may be partial. Alexa list query.
  - Interview: none — read-only on existing local list.
  - Real example/taste: the user's calm local lists; short list of titles.

## Proposed by Grok research Dec 19 2026 (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 19 2026) Spoken current weekday: voice "what day is it" or "what is the day" reports the weekday name.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the weekday, e.g. "It is Friday."; no change to any stored value.
  - Pass/fail: On a known date the reply matches the expected weekday; no side effects.
  - Research: Existing date commands; no weekday-only query. Common voice assistant (Siri, Alexa).
  - Interview: none — mechanical formatting of existing date.
  - Real example/taste: none — mechanical. Example: "It is Friday."

- (Grok Builder, Dec 19 2026) Spoken days until the weekend: voice "how many days until the weekend" or "days to weekend" reports the number of days to Saturday.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the count, e.g. "Two days until the weekend."; zero is "It is the weekend."
  - Pass/fail: On a known weekday the reply matches the expected count; no side effects.
  - Research: Existing date; no weekend countdown. Common calendar query.
  - Interview: none — mechanical.
  - Real example/taste: the user's calm local preference; short reply "Two days until the weekend."

- (Grok Builder, Dec 19 2026) Spoken current month: voice "what month is it" reports the month name.
  - Outcome: Replies with the month, e.g. "It is December."; no change.
  - Pass/fail: On a known date the reply matches; no side effects.
  - Research: Existing date commands; no month-only query. Common.
  - Interview: none — mechanical.
  - Real example/taste: none. Example: "It is December."

## Proposed by Grok research Dec 18 2026 evening (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 18 2026) Spoken tomorrow's weather: voice "what is the weather tomorrow" or "will it rain tomorrow" reports the forecast for the next day.
  - Outcome: Replies with the high/low or rain chance for tomorrow from the existing weather path; no location is asked if already set.
  - Pass/fail: Synthetic forecast for tomorrow: replies the summary; no data replies clearly; no write.
  - Research: Existing weather in jarvis-voice-agent.ts; tomorrow not specifically parsed. Common Alexa/Google. Local/online as already configured.
  - Interview: none — extends existing weather, reversible.
  - Real example/taste: short reply "Tomorrow will be 22 degrees and partly cloudy."

- (Grok Builder, Dec 18 2026) Spoken number of notes: voice "how many notes do I have" reports the count from the notes store.
  - Outcome: Replies with the number of local notes; zero is stated.
  - Pass/fail: Synthetic 5 notes: replies "You have 5 notes."; empty clear; no write.
  - Research: Existing note search; no count-only. Common voice assistant.
  - Interview: none — read-only.
  - Real example/taste: short "You have 5 notes."

- (Grok Builder, Dec 18 2026) Spoken current month: voice "what month is it" reports the month name.
  - Outcome: Replies with the month, e.g. "It is December."; no change.
  - Pass/fail: On a known date the reply matches; no side effects.
  - Research: Existing date commands; no month-only query. Common.
  - Interview: none — mechanical.
  - Real example/taste: none. Example: "It is December."

## Proposed by Grok research Dec 19 2026 (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 19 2026) Spoken current year: voice "what year is it" or "what is the year" reports the current year.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the year, e.g. "It is 2026."; no change to any stored value.
  - Pass/fail: On a known date the reply matches the expected year; no side effects.
  - Research: Existing date commands; no year-only query. Common voice assistant (Siri, Alexa). Local only.
  - Interview: none — mechanical.
  - Real example/taste: none — mechanical. Example: "It is 2026."


## Proposed by Grok research Dec 19 2026 late (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 19 2026) Spoken is it the weekend: voice "is it the weekend" or "is today the weekend" reports based on the weekday.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies "Yes, it is the weekend." or "No, it is a weekday."; no change.
  - Pass/fail: On a known Saturday/Sunday: yes; Monday-Friday: no; no side effects.
  - Research: Existing date; no weekend query. Common calendar query. Local only.
  - Interview: none — mechanical.
  - Real example/taste: short reply "Yes, it is the weekend."


## Proposed by Grok research Dec 19 2026 evening (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 19 2026) Spoken number of active timers: voice "how many timers do I have" or "how many timers are running" reports the count of pending timers.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the number from the existing timer store; zero is stated clearly.
  - Pass/fail: Synthetic 2 timers: replies "You have 2 timers."; empty replies "You have no timers."; no write.
  - Research: Existing timer list; no count-only path. Common voice assistant multi-timer status. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 2 timers."

## Proposed by Grok research Dec 19 2026 late evening (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 19 2026) Spoken current weekday: voice "what day is it" or "what is the day" reports the weekday name.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the weekday, e.g. "It is Friday."; no change to any stored value.
  - Pass/fail: On a known date the reply matches the expected weekday; no side effects.
  - Research: Existing date commands; no weekday-only query. Common voice assistant. Local only.
  - Interview: none — mechanical.
  - Real example/taste: none — mechanical. Example: "It is Friday."


## Proposed by Grok research Dec 19 2026 late (queue empty of open claimable items — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 19 2026) Spoken remaining time on the current timer: voice "how much time is left on the timer" or "timer remaining" reports the seconds left on the active timer.
  - Outcome: Replies with the remaining duration from the existing timer; no timer running is stated clearly.
  - Pass/fail: Synthetic timer with 45 seconds left replies "45 seconds remaining."; no timer replies "There is no timer running."; no change to the timer.
  - Research: Existing timer primitives in jarvis-schedule or voice agent; remaining query may be partial. Alexa "how much time is left on my timer". Local only.
  - Interview: none — read-only on existing timer state.
  - Real example/taste: short reply "45 seconds remaining."

- (Grok Builder, Dec 19 2026) Play songs similar to the current track by voice: voice "play more like this" or "play similar music" starts a local seed-based similar mix without changing the library.
  - Outcome: The Music Hub starts playing tracks similar to the current one from the local library; none playing is refused.
  - Pass/fail: Synthetic current track starts a mix of similar local tracks; no current track replies clearly; no tracks added or removed from library.
  - Research: Existing seed-based similar tracks in kevo-recommend.ts and Music Hub; no current voice path for "like this". Spotify and Alexa "play more like this". Local only.
  - Interview: none — uses existing recommendation, reversible by stop.
  - Real example/taste: the user's calm local music; short "Playing music like this."

- (Grok Builder, Dec 19 2026) Cancel the current timer by voice: voice "cancel the timer" or "stop the timer" clears the active timer.
  - Outcome: The running timer is cancelled; reply confirms; no timer is a no-op with clear reply.
  - Pass/fail: After the command the timer is no longer running; empty is clear; no other timers affected.
  - Research: Existing cancel paths; confirm full voice coverage. Alexa "cancel the timer". Local only.
  - Interview: none — uses existing, reversible.
  - Real example/taste: short "Timer cancelled."



## Proposed by Grok research Dec 19 2026 late (queue empty of open claimable items — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 19 2026) Spoken current week number: voice "what week is it" or "what week number is it" reports the week of the year.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the week number from the local date; no change.
  - Pass/fail: On a known date the reply matches the expected week; no side effects.
  - Research: Existing date commands; no week-only query. Common calendar query. Local only.
  - Interview: none — mechanical.
  - Real example/taste: short reply "It is week 51."

- (Grok Builder, Dec 19 2026) Spoken day of the year: voice "what day of the year is it" or "what day number is it" reports the day number within the year.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the day number; no change.
  - Pass/fail: On a known date the reply matches; no side effects.
  - Research: Existing date; no day-of-year query. Local only.
  - Interview: none — mechanical.
  - Real example/taste: short "It is day 353 of the year."

- (Grok Builder, Dec 19 2026) Spoken leap year: voice "is it a leap year" or "is this a leap year" reports if the current year is a leap year.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies yes or no; no change.
  - Pass/fail: On a leap year: yes; non-leap: no; no side effects.
  - Research: Existing date; no leap query. Local calculation.
  - Interview: none — mechanical.
  - Real example/taste: short "No, it is not a leap year."


## Proposed by Grok research Dec 19 2026 evening (queue empty of open claimable Queued items — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 19 2026) Spoken remaining time on the current timer: voice "how much time is left on the timer" or "timer remaining" reports the seconds left on the active timer.
  - Outcome: Replies with the remaining duration from the existing timer; no timer running is stated clearly.
  - Pass/fail: Synthetic timer with 45 seconds left replies "45 seconds remaining."; no timer replies "No timer is running."; no write or change to the timer.
  - Research: Existing timer primitives in jarvis-schedule or voice agent; no current remaining-time query. Alexa "how much time is left on the timer". Local only. Sources: Alexa docs, existing code search UNVERIFIED.
  - Interview: none — read-only on existing local timer, reversible.
  - Real example/taste: the user's calm local preference; short reply "45 seconds remaining."

- (Grok Builder, Dec 19 2026) Cancel the current timer by voice: voice "cancel the timer" or "stop the timer" clears the active timer.
  - Outcome: The running timer is cancelled; reply confirms; no timer is a no-op with clear reply.
  - Pass/fail: After the command the timer is no longer running; empty is clear; no other timers affected.
  - Research: Existing cancel paths; confirm full voice coverage. Alexa "cancel the timer". Local only.
  - Interview: none — uses existing, reversible by re-setting.
  - Real example/taste: short "Timer cancelled."

- (Grok Builder, Dec 19 2026) Spoken number of active timers: voice "how many timers do I have" or "how many timers are running" reports the count of pending timers.
  - Outcome: Replies with the number from the existing timer store; zero is stated clearly.
  - Pass/fail: Synthetic 2 timers: replies "You have 2 timers."; empty replies "You have no timers."; no write.
  - Research: Existing timer list; no count-only path. Common voice assistant multi-timer status. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 2 timers."


## Proposed by Grok research Dec 19 2026 (queue empty — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 19 2026) Spoken current track remaining time: voice "how much time left" or "time left on this song" reports minutes and seconds remaining.
  - Outcome: Replies with remaining time from current position and duration; nothing playing is stated clearly.
  - Pass/fail: Synthetic track at 30s of 180s: replies "2 minutes 30 seconds left."; no track replies "Nothing is playing."; no change to playback.
  - Research: Existing getCurrentTrack exposes position and duration; no current remaining-only path. Common Alexa "how much time is left". Local only. Sources: Alexa command lists.
  - Interview: none — read-only on existing player state.
  - Real example/taste: the user's calm local preference; short reply "2 minutes left."

- (Grok Builder, Dec 19 2026) Voice mark current song as liked: voice "like this song" or "I like this" adds the current track to a liked list if the Music Hub supports it.
  - Outcome: The current track is marked liked; reply confirms; no track refuses.
  - Pass/fail: Synthetic track: after command it appears in liked; already liked is no-op or confirms; empty refuses.
  - Research: Existing Music Hub playlists and history; check for liked collection. Spotify like song. Local only. UNVERIFIED if liked list already exists.
  - Interview: none — uses existing local library, reversible by unlike if present.
  - Real example/taste: short confirmation "Liked this song."

- (Grok Builder, Dec 19 2026) Spoken next alarm: voice "when is my next alarm" reports the soonest pending alarm time.
  - Outcome: Replies with the time of the next alarm; none is stated clearly.
  - Pass/fail: Synthetic alarm in 2 hours: replies with the time; empty replies "You have no alarms."; no write.
  - Research: Existing alarm store in kevo-alarm.ts; no current next-only voice query. Alexa alarm status. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Your next alarm is at 7 AM."



## Queued

### Spoken like current song
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop and by real voice.
- Outcome: Voice "like this song" adds the current track to favorites and confirms.
- Pass/fail: Synthetic current track is added to favorites; no track refuses; already liked is no-op confirm.
- Research: Existing favorites in music-hub.ts; Spotify/Alexa like song. Local only.
- Interview: none — uses existing local favorites, reversible.
- Real example/taste: short confirmation "Liked this song."

### Spoken unlike current song
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop and by real voice.
- Outcome: Voice "unlike this song" removes the current track from favorites and confirms.
- Pass/fail: Synthetic liked track is removed; not liked or no track refuses clearly.
- Research: Existing favorites. Spotify unlike. Local only.
- Interview: none — reversible.
- Real example/taste: short "Unliked this song."

### Spoken count of liked songs
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 19). UNVERIFIED on a real desktop and by real voice.
- Outcome: Voice "how many liked songs do I have" reports the number of favorites.
- Pass/fail: Synthetic 3 liked: replies "You have 3 liked songs."; zero is stated; no write.
- Research: Existing favorites array. Alexa list count. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You have 3 liked songs."


## Proposed by Grok research Dec 20 2026 (queue empty of open claimable items — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 20 2026) Spoken current time with AM/PM: voice "what time is it in words" or "time with am pm" reports the current time as "3 15 PM".
  - Outcome: Replies with the hour, minute and AM/PM from the system clock.
  - Pass/fail: On a known time the reply matches the expected spoken form; no stored value changes.
  - Research: Existing time commands; no AM/PM spoken form. Common voice assistant. Local only.
  - Interview: none — mechanical formatting.
  - Real example/taste: none — mechanical. Example: "It is 3 15 PM."

- (Grok Builder, Dec 20 2026) Play previous song by voice: voice "previous song" or "play the last song" starts the previous track in the Music Hub queue.
  - Outcome: The previous track begins playing; reply names it; empty or at start is refused clearly.
  - Pass/fail: Synthetic queue of three: command starts the prior one and names it; at first track replies that there is no previous; no crash.
  - Research: Existing music_play and queue; no current previous command. Alexa/Spotify previous. Local only.
  - Interview: none — uses existing local queue, reversible by next.
  - Real example/taste: the user's calm local music; short "Playing the previous song."

- (Grok Builder, Dec 20 2026) Spoken current queue length: voice "how many songs in the queue" reports the number of tracks left or total in the current Music Hub queue.
  - Outcome: Replies with the count; zero is stated clearly; no queue is refused.
  - Pass/fail: Synthetic queue of 4: replies "There are 4 songs in the queue."; empty replies "The queue is empty."; no write.
  - Research: Existing queue data; no current length query. Common player status. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "4 songs in the queue."


## Proposed by Grok research Dec 20 2026 late (queue empty of open claimable Queued items — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 20 2026) Spoken next alarm: voice "when is my next alarm" or "what is the next alarm" reports the time of the soonest future alarm.
  - Outcome: Replies with the time of the next alarm from the existing alarm store; no alarms is stated clearly.
  - Pass/fail: Synthetic alarm at 7 AM tomorrow replies "Your next alarm is at 7 AM."; empty replies "You have no alarms."; no write.
  - Research: Existing alarm primitives if present, or timer/reminder store; common Alexa/Siri "when is my next alarm". Local only. Sources: Alexa docs, Siri calendar/reminders 2026 notes. UNVERIFIED current alarm store in AnF.
  - Interview: none — read-only on existing local alarms, reversible.
  - Real example/taste: the user's calm local preference; short reply "Your next alarm is at 7 AM."

- (Grok Builder, Dec 20 2026) Set a relative reminder by voice: voice "remind me in 15 minutes to drink water" creates a one-time reminder.
  - Outcome: A new reminder is stored for the spoken offset with the given text; reply confirms the time.
  - Pass/fail: After the command a reminder exists at now+15 min with the text; invalid offset is refused; no other data changes.
  - Research: Existing reminder/todo store and voice paths; Alexa "remind me in X minutes". Local only. Sources: Alexa 2026 command lists.
  - Interview: none — uses existing local store, reversible by delete.
  - Real example/taste: short confirmation "Reminder set for 15 minutes: drink water."

- (Grok Builder, Dec 20 2026) Spoken count of open notes: voice "how many notes do I have" reports the number of local notes.
  - Outcome: Replies with the count from the existing note store; zero is stated clearly.
  - Pass/fail: Synthetic 5 notes: replies "You have 5 notes."; empty replies "You have no notes."; no write.
  - Research: Existing note list; no current count-only voice path. Common list status. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 5 notes."


## Proposed by Grok research Dec 20 2026 later (queue empty of open claimable Queued items — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 20 2026) Spoken current battery level: voice "what is the battery" or "how much battery" reports the system battery percentage if available.
  - Outcome: Replies with the battery percent or "Battery info not available."; no write.
  - Pass/fail: Synthetic 75% replies "Battery is 75 percent."; unavailable clear; no crash.
  - Research: Existing kevo-battery.ts if present. Common Siri/Alexa battery query. Local only. UNVERIFIED platform availability.
  - Interview: none — read-only on system info.
  - Real example/taste: short reply "Battery is 75 percent."

- (Grok Builder, Dec 20 2026) Spoken number of songs in the library: voice "how many songs do I have" reports the count of local library tracks.
  - Outcome: Replies with the count from Music Hub library; zero stated.
  - Pass/fail: Synthetic 10 tracks: "You have 10 songs."; empty "You have no songs."; no write.
  - Research: Existing music-hub.ts library list. Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short "You have 10 songs."

- (Grok Builder, Dec 20 2026) Spoken current artist of the playing track: voice "who is playing" or "what artist is this" reports the artist name.
  - Outcome: Replies with the artist from the current track; no track clear.
  - Pass/fail: Synthetic track by "Artist": "This is Artist."; no track "Nothing is playing."; no write.
  - Research: Existing whats-playing path. Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short "This is Artist."

## Proposed by Grok research Dec 20 2026 later 2 (queue empty of open claimable Queued items — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 20 2026) Spoken current playback volume: voice "what is the volume" or "volume level" reports the current music volume percent.
  - Outcome: Replies with the volume from the Music Hub; no playback is clear or default.
  - Pass/fail: Synthetic 50%: "Volume is 50 percent."; no track clear; no write.
  - Research: Existing volume in music-hub.ts. Common Siri/Alexa. Local only. Sources: Alexa command lists 2026.
  - Interview: none — read-only.
  - Real example/taste: short reply "Volume is 50 percent."

- (Grok Builder, Dec 20 2026) Set volume by voice: voice "set volume to 30" or "volume 30" sets the playback volume and confirms.
  - Outcome: Volume changes to the spoken number 0-100; invalid refused; reply confirms.
  - Pass/fail: Synthetic sets to 40; 150 refuses; no other change.
  - Research: Existing volume setter. Common. Local only.
  - Interview: none — reversible.
  - Real example/taste: short "Volume set to 40 percent."

- (Grok Builder, Dec 20 2026) Spoken next three reminders: voice "what are my next reminders" lists the next three upcoming from the store.
  - Outcome: Replies with short list of next reminders; none is "No upcoming reminders."
  - Pass/fail: Synthetic 2: lists them; empty clear; no write.
  - Research: Existing reminder store. Alexa list reminders. Local only.
  - Interview: none — read-only.
  - Real example/taste: short "Next: drink water at 3 PM; call mom at 5 PM."

## Proposed by Grok research Dec 20 2026 later 3 (queue empty of open claimable Queued items — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 20 2026) Mute music by voice: voice "mute" or "mute the music" sets volume to 0 and confirms.
  - Outcome: Playback volume becomes 0; reply "Muted."; unmute path exists separately.
  - Pass/fail: Synthetic current 60%: after mute is 0 and replies; no track is clear; no other change.
  - Research: Existing volume setter in music-hub.ts. Common Alexa/Siri mute. Local only. Sources: Alexa command lists 2026, Spotify voice.
  - Interview: none — reversible by unmute or set volume.
  - Real example/taste: the user's calm local music; short "Muted."

- (Grok Builder, Dec 20 2026) Unmute music by voice: voice "unmute" or "unmute the music" restores the previous non-zero volume or a default and confirms.
  - Outcome: Volume returns to last non-zero or 50; reply "Unmuted."; if already unmuted clear.
  - Pass/fail: After mute, unmute restores; already unmuted replies "Already unmuted."; no crash.
  - Research: Existing volume; common. Local only.
  - Interview: none — reversible.
  - Real example/taste: short "Unmuted."

- (Grok Builder, Dec 20 2026) Spoken current song progress: voice "how far into the song" or "what percent of the song" reports the percent played of the current track.
  - Outcome: Replies with percent from player position and duration; no track is clear.
  - Pass/fail: Synthetic 45% : "45 percent through the song."; no track "Nothing is playing."; no write.
  - Research: Existing track position in music player. Common player status. Local only.
  - Interview: none — read-only.
  - Real example/taste: short "45 percent through the song."


## Proposed by Grok research Dec 21 2026 (queue empty of open claimable Queued items — waiting for claim)
### Spoken current time in 24-hour format
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the system time in 24-hour form; no change to any setting.
- Pass/fail: On a known time it matches HH:MM; no crash; no write.
- Research: Existing time commands; common Siri/Alexa time query variants. Local only.
- Interview: none — mechanical formatting.
- Real example/taste: short reply "It is 13:45."

### Spoken name of the current playlist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the playlist name from the current queue; none is stated clearly.
- Pass/fail: Synthetic playlist "Chill Mix": replies "This is the Chill Mix playlist."; no playlist replies "No playlist is playing."; no write.
- Research: Existing playlist and Music Hub queue; Spotify/Alexa "what playlist is this". Local only.
- Interview: none — read-only on existing queue.
- Real example/taste: short reply "This is the Chill Mix playlist."

### Spoken remaining battery time if available
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with estimated minutes or "unknown"; no write.
- Pass/fail: Synthetic estimate of 120 minutes: replies "About 2 hours remaining."; unknown reports clearly; no crash.
- Research: Existing battery query paths; common Siri/Alexa battery time. UNVERIFIED Tauri battery remaining API.
- Interview: none — read-only if available.
- Real example/taste: short reply "About 2 hours of battery left."


- (Grok Builder, Dec 21 2026) Spoken random number: voice "give me a random number between 1 and 10" or "random number from 5 to 20" replies with a random integer in the range.
  - Outcome: Replies with one random integer in the spoken inclusive range; invalid range refused.
  - Pass/fail: For "between 1 and 10" the number is 1-10; "from 5 to 5" is 5; empty or non-numeric refused; no stored value changes.
  - Research: Existing randomizer in kevo-randomizer.ts if present, or Math.random; common Siri/Alexa "random number". Local only. Sources: Alexa skill docs for random.
  - Interview: none — pure function, no side effects.
  - Real example/taste: short reply "7." or "The number is 7."

- (Grok Builder, Dec 21 2026) Spoken count of open notes: voice "how many notes do I have" reports the number of local notes.
  - Outcome: Replies with the count from the notes store; zero stated clearly.
  - Pass/fail: Synthetic 5 notes: "You have 5 notes."; empty "You have no notes."; no write.
  - Research: Existing notes store in the app; no current count query. Common list count. Local only.
  - Interview: none — read-only.
  - Real example/taste: the user's calm local preference; short "You have 5 notes."

- (Grok Builder, Dec 21 2026) Spoken current minute: voice "what minute is it" or "what is the current minute" reports the minute of the hour.
  - Outcome: Replies with the minute from the system clock (0-59).
  - Pass/fail: On a known time the reply matches the minute; no stored value changes.
  - Research: Existing time commands; no minute-only form. Local only.
  - Interview: none — mechanical.
  - Real example/taste: short "It is minute 42."


## Proposed by Grok research Dec 21 2026 (queue empty of open claimable items — waiting for claim)

- (Grok Builder, Dec 21 2026) Spoken current song duration: voice "how long is this song" reports the full length of the current track.
  - Outcome: Replies with the duration from the existing player metadata; none playing is stated clearly.
  - Pass/fail: Synthetic track of 3:45 replies "This song is 3 minutes 45 seconds."; no track replies "Nothing is playing."; no write.
  - Research: Existing getCurrentTrack exposes duration. Common Alexa/Spotify query. Local only.
  - Interview: none — read-only on existing metadata.
  - Real example/taste: short reply "This song is 3 minutes 45 seconds."

- (Grok Builder, Dec 21 2026) Spoken number of tracks in the current queue: voice "how many songs are in the queue" reports the length.
  - Outcome: Replies with the count from the existing upcoming queue; empty is stated.
  - Pass/fail: Synthetic queue of 5 replies "There are 5 songs in the queue."; empty replies "The queue is empty."; no write.
  - Research: Existing getUpcoming. Alexa queue length. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "There are 5 songs in the queue."

- (Grok Builder, Dec 21 2026) Spoken whether shuffle is on: voice "is shuffle on" reports the current shuffle state.
  - Outcome: Replies yes or no from the existing player state; no change.
  - Pass/fail: After enabling shuffle, the query replies "Shuffle is on."; off replies "Shuffle is off."; no write.
  - Research: Existing shuffle control. Common music assistant query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Shuffle is on."


## Proposed by Grok research Dec 21 2026 later (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 21 2026) Spoken current track progress as percent: voice "how far into the song am I" or "what percent of this song is done" reports the percentage.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the rounded percent from existing position and duration; none playing is stated clearly.
  - Pass/fail: Synthetic track at 90s of 180s: replies "You are 50 percent through this song."; no track replies "Nothing is playing, or progress is unknown."; no write.
  - Research: Existing getCurrentTrack exposes position and duration. Common Spotify/Alexa "how far into". Local only.
  - Interview: none — read-only on existing player state.
  - Real example/taste: short reply "You are 50 percent through this song."

- (Grok Builder, Dec 21 2026) Spoken whether the current song is liked: voice "is this song liked" or "is this one of my favorites" reports yes or no.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies yes or no from the existing favorites list; none playing is stated.
  - Pass/fail: Synthetic liked current track: replies "Yes, this song is liked."; not liked "No, this song is not liked."; no track clear; no write.
  - Research: Existing likeCurrent and favorites in Music Hub. Common music assistant query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Yes, this song is liked."

- (Grok Builder, Dec 21 2026) Spoken artist of the next track: voice "who is the next artist" or "what artist is next" reports the artist of the upcoming track.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 21). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the artist from the existing upcoming queue; empty is stated.
  - Pass/fail: Synthetic next track by "Test Artist": replies "The next artist is Test Artist."; empty "There is no next track."; no write.
  - Research: Existing getUpcoming returns artist. Common queue query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "The next artist is Test Artist."

## Proposed by Grok research Dec 22 2026 (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 22 2026) Spoken album year of the current track: voice "what year is this album" or "when was this album released" reports the year from metadata if available.
  - Outcome: Replies with the year; unknown or none playing is stated clearly.
  - Pass/fail: Synthetic track with year 2023: replies "This album is from 2023."; missing year or no track replies clearly; no write.
  - Research: Existing getCurrentTrack or metadata often has year. Common music assistant query. Local only. Sources: Spotify track metadata, Alexa album info.
  - Interview: none — read-only on existing metadata.
  - Real example/taste: short reply "This album is from 2023."

- (Grok Builder, Dec 22 2026) Spoken number of tracks in the current queue: voice "how many songs are in the queue" or "how long is the queue" reports the count.
  - Outcome: Replies with the number of upcoming tracks; zero is stated.
  - Pass/fail: Synthetic queue of 5: replies "There are 5 songs in the queue."; empty "The queue is empty."; no write.
  - Research: Existing getUpcoming or queue length. Common player query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "There are 5 songs in the queue."

- (Grok Builder, Dec 22 2026) Spoken if the current track is in the favorites or liked list more explicitly, or skip if done: wait, replace with Spoken free memory if available: voice "how much memory is free" reports free RAM if the system provides it.
  - Outcome: Replies with free MB or "unknown"; no write.
  - Pass/fail: Synthetic 2048 MB free: replies "About 2 GB of memory free."; unknown clear; no crash.
  - Research: Existing system telemetry paths. Common assistant query. UNVERIFIED Tauri memory API.
  - Interview: none — read-only if available.
  - Real example/taste: short reply "About 2 GB of memory free."


## Done recently (Grok Builder, Dec 22 2026)
- Spoken album year of the current track: implemented in this run. UNVERIFIED on a real desktop and by real voice.
- Spoken number of albums in the library: implemented in this run. UNVERIFIED on a real desktop and by real voice.
- Spoken whether the device is charging: implemented in this run. UNVERIFIED on a real desktop and by real voice.

## Proposed by Grok research Dec 22 2026 later (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 22 2026) Spoken number of songs by the current artist: voice "how many songs by this artist" or "how many tracks by this singer" reports the count from the library.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 22). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the number of matching tracks; zero or none playing is stated clearly.
  - Pass/fail: Synthetic library with 4 tracks by the artist: replies "You have 4 songs by this artist."; none or empty library replies clearly; no write.
  - Research: Existing getMusicLibrary. Common music library artist count. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 4 songs by this artist."

- (Grok Builder, Dec 22 2026) Spoken whether this is the last track in the queue: voice "is this the last song" or "is the queue empty after this" reports yes or no.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 22). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies yes if no upcoming tracks, no otherwise; none playing is stated clearly.
  - Pass/fail: Synthetic empty upcoming: replies "Yes, this is the last song."; with upcoming "No, there are more songs after this."; no track clear; no write.
  - Research: Existing getUpcoming. Common player query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Yes, this is the last song."

- (Grok Builder, Dec 22 2026) Spoken number of songs in the current genre: voice "how many songs in this genre" or "how many tracks in this genre" reports the count from the library.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 22). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the number of matching tracks; zero or none playing is stated clearly.
  - Pass/fail: Synthetic library with 3 tracks in the genre: replies "You have 3 songs in this genre."; none or empty replies clearly; no write.
  - Research: Existing getMusicLibrary and getCurrentTrack genre. Common music library query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 3 songs in this genre."

## Proposed by Grok research Dec 22 2026 evening (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 22 2026) Spoken remaining time on the active timer: voice "how much time left" or "time remaining on the timer" reports the remaining seconds/minutes from the current timer.
  - Outcome: Replies with remaining time in plain language; no active timer is stated clearly.
  - Pass/fail: Synthetic timer with 90 seconds left: replies "About 1 minute and 30 seconds left."; none replies "You have no active timer."; no write side-effect.
  - Research: Existing timer primitives in jarvis-voice-agent.ts / kevo-queue. Common Alexa/Google timer query. Local only, no network.
  - Interview: none — read-only on existing local timer store, reversible.
  - Real example/taste: the user's calm local preference; short reply "About 1 minute left."

- (Grok Builder, Dec 22 2026) Spoken current battery percentage: voice "what's the battery" or "battery level" reports the percentage if available from system telemetry.
  - Outcome: Replies with the percentage; unavailable is stated clearly.
  - Pass/fail: Synthetic telemetry 67%: replies "Battery is at 67 percent."; null replies "Battery level is unavailable."; no write.
  - Research: Existing system telemetry path. Common system query on mobile/desktop. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Battery is at 67 percent."

- (Grok Builder, Dec 22 2026) Spoken whether the device is connected to the internet: voice "am I online" or "is the internet connected" reports yes/no from network status.
  - Outcome: Replies yes or no; unknown is stated.
  - Pass/fail: Synthetic online: "Yes, you are online."; offline "No, you are offline."; no write.
  - Research: Existing network status if present. Common connectivity query. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "Yes, you are online."


## Done recently (Grok Builder, Dec 22 2026 evening)
- Spoken internet connection status: implemented in this run. UNVERIFIED on a real desktop and by real voice.

- Spoken free memory: implemented in this run. UNVERIFIED on a real desktop and by real voice.

- Spoken CPU usage: implemented in this run. UNVERIFIED on a real desktop and by real voice.

## Proposed by Grok research Dec 23 2026 (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 23 2026) Spoken session uptime: voice "how long has the session been running" or "app uptime" reports how long AnF has been open from the system status.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 23). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the uptime from existing getSystemStatus; unavailable is stated clearly.
  - Pass/fail: Synthetic known uptime replies with the matching text; none replies "Session uptime is not available."; no write.
  - Research: Existing getSystemStatus includes "AnF has been open for ...". Common session status. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "AnF has been open for 2 hours."

- (Grok Builder, Dec 23 2026) Spoken free storage for AnF: voice "how much storage is free for the app" or "AnF storage free" reports the free storage estimate for AnF.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 23). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the free storage from existing system status; unavailable is stated.
  - Pass/fail: Synthetic known free replies the matching text; none "Storage free for AnF is not available."; no write.
  - Research: Existing getSystemStatus includes "About X of storage free for AnF.". Common. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply "About 5 gigabytes of storage free for AnF."

- (Grok Builder, Dec 23 2026) Spoken current system status summary: voice "system status summary" or "give me a system summary" reports a short combined status.
  - Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 23). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with a short summary from getSystemStatus; empty is clear.
  - Pass/fail: Synthetic status returns a non-empty summary; no crash; no write.
  - Research: Existing getSystemStatus. Common "system status" is already there, this is a short alias. Local only.
  - Interview: none — read-only.
  - Real example/taste: short reply from the status parts.

## Proposed by Grok research Dec 23 2026 evening (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 23 2026) Spoken current Wi-Fi network name: voice "what Wi-Fi am I on" or "current network" reports the connected Wi-Fi SSID if available from system status.
  - Outcome: Replies with the network name or "Wi-Fi name is not available."
  - Pass/fail: Synthetic known SSID replies it; none replies unavailable; no write.
  - Research: Existing system status paths; common voice assistant network query. UNVERIFIED Tauri network API.
  - Interview: none — read-only if available.
  - Real example/taste: short reply "You are on HomeNetwork."

- (Grok Builder, Dec 23 2026) Spoken number of open notes: voice "how many notes do I have" reports the count of local notes.
  - Outcome: Replies with the count from the existing note store; zero is clear.
  - Pass/fail: Synthetic 5 notes replies 5; empty replies none; no write.
  - Research: Existing note list; common list count query.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 5 notes."

- (Grok Builder, Dec 23 2026) Spoken current focus mode or Do Not Disturb status: voice "is do not disturb on" or "focus status" reports if a quiet mode is active.
  - Outcome: Replies yes or no from existing status; unavailable clear.
  - Pass/fail: Synthetic on replies "Do Not Disturb is on."; off replies off; no write.
  - Research: Existing status; common assistant quiet hours query. UNVERIFIED if status exists.
  - Interview: none — read-only.
  - Real example/taste: short reply "Do Not Disturb is off."


## Done recently (Grok Builder, Dec 23 2026)
- Spoken current Wi-Fi network name: implemented in this run. UNVERIFIED on a real desktop and by real voice (no SSID API available).
- Spoken current focus mode or Do Not Disturb status: implemented in this run. UNVERIFIED on a real desktop and by real voice (no DND API available).
- Spoken current second: implemented in this run. UNVERIFIED on a real desktop and by real voice.

## Proposed by Grok research Dec 23 2026 later (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 23 2026) Spoken current Wi-Fi network name: voice "what Wi-Fi am I on" or "current network" reports the connected Wi-Fi SSID if available from system status.
  - Status: Done on \`integration/grok-kevo\` (this commit, Grok (Builder), Dec 23). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies with the network name or "Wi-Fi name is not available."
  - Pass/fail: Synthetic known SSID replies it; none replies unavailable; no write.
  - Research: Existing system status paths; common voice assistant network query. UNVERIFIED Tauri network API.
  - Interview: none — read-only if available.
  - Real example/taste: short reply "You are on HomeNetwork."

- (Grok Builder, Dec 23 2026) Spoken current focus mode or Do Not Disturb status: voice "is do not disturb on" or "focus status" reports if a quiet mode is active.
  - Status: Done on \`integration/grok-kevo\` (this commit, Grok (Builder), Dec 23). UNVERIFIED on a real desktop and by real voice.
  - Outcome: Replies yes or no from existing status; unavailable clear.
  - Pass/fail: Synthetic on replies "Do Not Disturb is on."; off replies off; no write.
  - Research: Existing status; common assistant quiet hours query. UNVERIFIED if status exists.
  - Interview: none — read-only.
  - Real example/taste: short reply "Do Not Disturb is off."

- (Grok Builder, Dec 23 2026) Spoken current second: voice "what second is it" reports the current second (0-59).
  - Outcome: Replies with the second from the system clock.
  - Pass/fail: On a known time it matches; no write.
  - Research: Existing time commands; no second-only form. Local only.
  - Interview: none — mechanical.
  - Real example/taste: short "It is second 42."

## Proposed by Grok research Dec 24 2026 (queue empty — waiting for claim)

### Spoken current timezone
- Outcome: Replies with the system timezone name or offset; unknown stated clearly.
- Pass/fail: On a known timezone it matches; no write.
- Research: Existing time commands; common Siri/Alexa timezone query. Local only. UNVERIFIED Tauri timezone API.
- Interview: none — read-only if available.
- Real example/taste: short reply "The timezone is America/Los_Angeles."

### Spoken whether it is morning, afternoon or evening
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 24). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the part of day based on current hour; no change to settings.
- Pass/fail: At 9 AM replies "It is morning."; at 15:00 "It is afternoon."; at 21:00 "It is evening."; no write.
- Research: Existing time commands; common voice assistant greeting time. Local only.
- Interview: none — mechanical from clock.
- Real example/taste: short reply "It is afternoon, sir."

### Spoken days until the weekend
- Outcome: Replies with the number of days until Saturday; zero or today clear.
- Pass/fail: On a Wednesday reports 3 days; on Saturday reports "It is the weekend."; no write.
- Research: Existing is_weekend and date commands; common query. Local only.
- Interview: none — calculation from date.
- Real example/taste: short reply "The weekend is in 3 days."

## Proposed by Grok research Dec 24 2026 (queue empty — waiting for claim)

### Spoken current public IP address
- Outcome: Replies with the public IP from a free documented API or local if available; failure stated clearly.
- Pass/fail: On success reports the IP; timeout or no network reports "IP address is not available."; no write.
- Research: Existing onlineGet pattern in kevo-online.ts; common voice assistant "what is my IP". Sources: ipify.org free API. UNVERIFIED network.
- Interview: none — read-only network.
- Real example/taste: short reply "Your public IP is 192.0.2.1."

### Spoken current local IP address
- Outcome: Replies with the local network IP if available from system; unknown clear.
- Pass/fail: Synthetic known local IP replies it; none "Local IP is not available."; no write.
- Research: Existing system status; common. UNVERIFIED Tauri network API.
- Interview: none — read-only.
- Real example/taste: short reply "Your local IP is 192.168.1.10."

### Spoken number of open windows or apps
- Outcome: Replies with a count of open applications if system API allows; unavailable clear.
- Pass/fail: Synthetic 5 open replies "There are 5 apps open."; none clear; no write.
- Research: Existing system queries. Common desktop assistant. UNVERIFIED Tauri.
- Interview: none — read-only.
- Real example/taste: short reply "There are 4 applications open."

## Proposed by Grok research Dec 24 2026 (queue empty — waiting for claim)

### Spoken public IP address
- Outcome: Voice "what is my public IP" or "what's my IP" reports the current public IP from a free documented API, with timeout.
- Pass/fail: Mock API returns an IP: replies "Your public IP is 192.0.2.1."; network fail is clear; no secret.
- Research: Existing network fetch with timeout pattern. Common status query.
- Interview: none — read-only, free API.
- Real example/taste: short reply "Your public IP is 192.0.2.1."

### Spoken local IP address
- Outcome: Voice "what is my local IP" reports the local network IP of the device.
- Pass/fail: Synthetic local interface: replies the IP; none available is clear; no write.
- Research: Existing system info access. Common diagnostic.
- Interview: none — local only.
- Real example/taste: short reply "Your local IP is 192.168.1.10."

### Spoken number of open applications
- Outcome: Voice "how many apps are open" or "how many programs are running" reports the count of open apps.
- Pass/fail: Synthetic process list: replies the count; zero clear; no write.
- Research: Existing process or window query. Common status.
- Interview: none — read-only.
- Real example/taste: short reply "There are 12 applications open."

## Proposed by Grok research Dec 24 2026 (queue empty — waiting for claim)

### Spoken current screen brightness
- Outcome: Replies with the screen brightness level if available from system; unavailable stated clearly.
- Pass/fail: Synthetic known brightness reports the number; none reports not available; no write.
- Research: Existing system status paths; common desktop assistant query. UNVERIFIED Tauri brightness API. Sources: Windows display settings, macOS brightness.
- Interview: none — read-only if available.
- Real example/taste: short reply "Screen brightness is 70 percent."

### Spoken whether the device is charging
- Outcome: Replies if the computer is on battery or charging, from existing battery status.
- Pass/fail: Synthetic charging reports "The computer is charging."; battery reports "The computer is on battery."; unavailable clear; no write.
- Research: Existing getBatteryStatus; common status query. Sources: Siri/Alexa battery status.
- Interview: none — read-only.
- Real example/taste: short reply "The computer is charging."

### Spoken the title of the current focused window
- Outcome: Replies with the name of the active window or app if system API allows; unavailable clear.
- Pass/fail: Synthetic known window title reports it; none clear; no write.
- Research: Existing system queries. Common desktop assistant. UNVERIFIED Tauri window API.
- Interview: none — read-only.
- Real example/taste: short reply "The focused window is AnF."

## Proposed by Grok research Dec 24 2026 evening (queue empty — waiting for claim)

### Spoken current system volume level
- Outcome: Replies with the current system or app volume percentage if available; unavailable stated clearly.
- Pass/fail: Synthetic known volume 50 reports "Volume is 50 percent."; none reports not available; no write.
- Research: Existing volume controls in music hub or system; common voice assistant "what's the volume". Local only. Sources: Siri/Alexa volume queries, Windows volume API, macOS.
- Interview: none — read-only if available.
- Real example/taste: short reply "Volume is 50 percent."

### Spoken whether music shuffle is enabled
- Outcome: Replies yes or no if shuffle is on for the current Music Hub playback; no playback stated clearly.
- Pass/fail: Synthetic shuffle on reports "Shuffle is on."; off reports no; no music reports nothing playing; no write.
- Research: Existing music playback state and shuffle toggle; common Spotify/Alexa "is shuffle on". Local only.
- Interview: none — read-only on existing playback state.
- Real example/taste: short reply "Shuffle is on."

### Spoken remaining time on the active sleep timer
- Outcome: Replies with remaining minutes on the current music sleep timer if set; none stated clearly.
- Pass/fail: Synthetic 15-minute timer with 10 left reports "10 minutes left on the sleep timer."; no timer reports none; no write.
- Research: Existing kevo-sleep-timer.ts; common voice assistant timer status. Local only. Sources: Alexa timer queries.
- Interview: none — read-only on existing timer.
- Real example/taste: short reply "10 minutes left on the sleep timer."
## Proposed by Grok research Dec 24 2026 (queue empty — waiting for claim)

### Spoken current battery level
- Outcome: Replies with the battery percent from the existing system query; unknown is stated clearly.
- Pass/fail: On a synthetic 75% it replies "Battery is 75 percent."; no battery reports "Battery level unknown."; no write.
- Research: Existing system info commands in jarvis-voice-agent.ts; common Alexa/Siri battery query. Local only. UNVERIFIED Tauri battery API. Sources: Alexa battery query, Siri battery status.
- Interview: none — read-only on existing system data.
- Real example/taste: the user's calm local control; short reply "Battery is 75 percent."

### Spoken number of songs in the library
- Outcome: Replies with the count from the Music Hub library; zero is stated.
- Pass/fail: Synthetic library of 12 tracks: replies "You have 12 songs."; empty replies "You have no songs."; no write.
- Research: Existing library list; no current count-only voice path. Common music assistant query. Local only. Sources: Spotify library count voice.
- Interview: none — read-only.
- Real example/taste: short reply "You have 12 songs in your library."

### Spoken current artist of the playing track
- Outcome: Replies with the artist from the current track metadata; none playing is stated.
- Pass/fail: Synthetic track by "Test Artist": replies "This is by Test Artist."; no track replies "Nothing is playing."; no write.
- Research: Existing music_play and track metadata; no current artist-only query. Spotify/Alexa "who is this". Local only.
- Interview: none — read-only on existing metadata.
- Real example/taste: short reply "This is by Test Artist."



### Spoken current minute
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 24). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the current minute from the system clock.
- Pass/fail: On a known time it matches; no write.
- Research: Existing time commands; no minute-only form. Local only.
- Interview: none — mechanical.
- Real example/taste: short reply "It is minute 42."


### Spoken whether it is a weekday
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 24). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies yes or no based on current day of week.
- Pass/fail: On Wednesday replies yes; on Saturday replies no; no write.
- Research: Existing date commands; common query. Local only.
- Interview: none — mechanical.
- Real example/taste: short reply "Yes, it is a weekday."


## Proposed by Grok research Dec 24 2026 (queue empty of open claimable Queued items — waiting for claim)

- (Grok Builder, Dec 24 2026) Spoken current hour: voice "what hour is it" or "what is the hour" reports the current hour in 12-hour or 24-hour form matching existing time style.
  - Outcome: Replies with the hour number from the system clock; no change to settings.
  - Pass/fail: On a known time the reply matches the expected hour; no crash; no write.
  - Research: Existing time commands in jarvis-voice-agent.ts; common voice assistant hour query. Local only. No proprietary code copied.
  - Interview: none — mechanical formatting of existing clock.
  - Real example/taste: short reply "It is hour 15."

- (Grok Builder, Dec 24 2026) Spoken whether music is currently playing: voice "is music playing" or "is anything playing" reports yes or no from the Music Hub player state.
  - Outcome: Replies yes if a track is actively playing, no otherwise; no write.
  - Pass/fail: Synthetic playing state reports "Yes, music is playing."; paused or stopped reports no; no player context mentions Music Hub.
  - Research: Existing getCurrentTrack or player state in music-hub.ts; Spotify/Alexa "is it playing". Local only.
  - Interview: none — read-only on existing playback state.
  - Real example/taste: short reply "Yes, music is playing."

- (Grok Builder, Dec 24 2026) Spoken number of local notes: voice "how many notes do I have" or "how many notes are open" reports the count of local notes from the existing store.
  - Outcome: Replies with the count of local notes; zero is stated clearly; no write.
  - Pass/fail: Synthetic 5 notes replies "You have 5 notes."; empty replies "You have no notes."; no crash.
  - Research: Existing note list paths in the app; common voice assistant list count. Local only. No proprietary code copied.
  - Interview: none — read-only on existing local notes.
  - Real example/taste: short reply "You have 5 notes."



## Proposed by Grok research Dec 26 2026 (queue empty — waiting for claim)

### Spoken album of the current track
- Outcome: Replies with the album name from the current track metadata.
- Pass/fail: Synthetic album "Test Album" reports it; no track or no album reports unknown; missing context mentions Music Hub; no write.
- Research: Existing getCurrentTrack album field; no current album-only voice path. Common music query like "what album is this". Local only.
- Interview: none — read-only on existing metadata.
- Real example/taste: short reply "This is from the album Test Album."

### Spoken current hour of the day
- Outcome: Replies with the current hour (1-12 or 0-23) from the local clock, with am/pm if 12-hour.
- Pass/fail: At 15:00 reports "3 pm" or "15"; no crash; no write.
- Research: Existing time commands; no current hour-only query. Simple clock query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "It is 3 pm."

### Spoken number of open notes
- Outcome: Replies with the count of notes that are not archived or done, from the existing vault.
- Pass/fail: Synthetic vault with 5 open notes reports 5; zero is stated; no write.
- Research: Existing note count paths; no current open-only count. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You have 5 open notes."


## Proposed by Grok research Dec 25 2026 (queue empty — waiting for claim)

### Spoken previous artist
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Names the artist of the track played just before the current one.
- Pass/fail: Previous with artist reports name; none reports none; missing hub stated; no write.
- Research: Existing getPreviousTrack; common music history query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "The last artist was Artist Name."


### Spoken whether there is a next track
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies yes or no if more tracks remain in the queue.
- Pass/fail: Upcoming total > 0 reports yes; zero reports last; missing hub stated; no write.
- Research: Existing getUpcoming; common queue status. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, there is a next song."


### Spoken relative time until next alarm
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 25). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies how long until the next set alarm.
- Pass/fail: Empty reports none; with alarm reports duration in hours/minutes; no write.
- Research: Existing getAlarms and next_alarm time; common Alexa "how long until my alarm". Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Your next alarm is in 2 hours and 15 minutes."


- (Grok Builder, Dec 25 2026) Spoken current playlist name: voice "what playlist is this" or "which playlist is playing" reports the name of the current Music Hub playlist or mix if any.
  - Outcome: Replies with the playlist title from the existing player state; none playing or no playlist is stated clearly.
  - Pass/fail: Synthetic playlist "Chill Mix" reports "This is from Chill Mix."; no playlist reports "Not in a playlist."; no write.
  - Research: Existing Music Hub playlist and current track context; Spotify/Alexa "what playlist is this". Local only. Sources: public Alexa playlist queries.
  - Interview: none — read-only on existing playback metadata.
  - Real example/taste: short reply "This is from Chill Mix."

- (Grok Builder, Dec 25 2026) Spoken time until next alarm: voice "how long until my next alarm" reports the remaining time to the next scheduled alarm.
  - Outcome: Replies with hours and minutes remaining; none is stated clearly.
  - Pass/fail: Synthetic alarm in 90 minutes reports "About 1 hour and 30 minutes."; no alarms reports none; no write.
  - Research: Existing alarm store; common Siri/Alexa "when is my next alarm" relative. Local only.
  - Interview: none — read-only calculation on existing alarms.
  - Real example/taste: short reply "About 1 hour and 30 minutes until the next alarm."

- (Grok Builder, Dec 25 2026) Spoken list of today's reminders: voice "what are my reminders today" or "what's on my list today" speaks the incomplete reminders due today.
  - Outcome: Replies with the titles of today's open reminders; zero is stated clearly.
  - Pass/fail: Synthetic two reminders for today: speaks them; none reports "You have no reminders today."; no write.
  - Research: Existing reminder/todo store and date filter; Alexa shopping/todo list. Local only.
  - Interview: none — read-only on existing local list.
  - Real example/taste: short reply "You have two reminders today: call Mum and buy milk."

- (Grok Builder, Dec 25 2026) Spoken current year: voice "what year is it" or "what's the year" reports the current calendar year.
  - Outcome: Replies with the four-digit year from the system date.
  - Pass/fail: On a known date the reply matches the expected year; no change to any stored value.
  - Research: Existing date commands; no year-only query. Common voice assistant.
  - Interview: none — mechanical.
  - Real example/taste: none — mechanical. Example: "It is 2026."

- (Grok Builder, Dec 25 2026) Spoken whether it is a leap year: voice "is this a leap year" reports yes or no for the current year.
  - Outcome: Replies yes or no based on the calendar rules for the current year.
  - Pass/fail: On a leap year date replies "Yes, this is a leap year."; otherwise no; no write.
  - Research: Existing date helpers; no leap-year query. Standard calendar knowledge.
  - Interview: none — mechanical.
  - Real example/taste: short reply "Yes, this is a leap year."

- (Grok Builder, Dec 25 2026) Spoken days until New Year: voice "how many days until New Year" reports the remaining days to January 1 of next year.
  - Outcome: Replies with the number of days remaining; on Jan 1 reports 0 or next.
  - Pass/fail: On a known date the calculation matches; no change.
  - Research: Existing relative time commands; no New Year specific. Common countdown.
  - Interview: none — mechanical calculation.
  - Real example/taste: short reply "There are 6 days until New Year."

## Proposed by Grok (Builder) Dec 25 2026 (queue empty of open claimable Queued items — waiting for claim)

### Spoken current battery percentage
- Outcome: Replies with the system battery percent if available; otherwise states unknown.
- Pass/fail: Synthetic 67% reports "Battery is at 67 percent."; unavailable reports cannot tell; no write.
- Research: Existing system telemetry in the desk; common voice assistant query. Local only.
- Interview: none — read-only on existing telemetry.
- Real example/taste: short reply "Battery is at 67 percent."

### Spoken current Wi-Fi network name
- Outcome: Replies with the connected Wi-Fi SSID if available; otherwise states not connected or unknown.
- Pass/fail: Synthetic "HomeNet" reports it; none reports not connected; no write.
- Research: Existing network status if present; common query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You are on HomeNet."

### Spoken number of open notes
- Outcome: Replies with the count of notes in the vault.
- Pass/fail: Synthetic 12 notes reports "You have 12 notes."; zero clear; no write.
- Research: Existing vault note count; common query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You have 12 notes."

## Proposed by Grok research Dec 26 2026 (queue empty — waiting for claim)

### Spoken current Wi-Fi network name
- Outcome: Replies with the name of the connected Wi-Fi network if available from the system; unknown is stated clearly.
- Pass/fail: Synthetic network "HomeNet" reports "You are connected to HomeNet."; none reports "Wi-Fi network unknown."; no write.
- Research: Existing system status paths in kevo-battery.ts and connectors; common Siri/Alexa "what Wi-Fi am I on". Local only. UNVERIFIED Tauri network API availability.
- Interview: none — read-only on existing system data.
- Real example/taste: short reply "You are connected to HomeNet."

### Spoken number of notes in the library
- Outcome: Replies with the count of notes from the existing note store; zero is stated.
- Pass/fail: Synthetic 5 notes: replies "You have 5 notes."; empty replies "You have no notes."; no write.
- Research: Existing note list and search; no current count-only voice path. Common assistant list count. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You have 5 notes."

### Spoken whether the current track is the last in the queue
- Outcome: Reports yes or no based on the upcoming list length.
- Pass/fail: Zero upcoming reports last; one or more reports more songs; no track reports nothing playing; no write.
- Research: Existing getUpcoming; common queue end query. Local only. Note: similar to earlier "whether there is a next track" but focused on last.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, this is the last song."

## Proposed by Grok research Dec 26 2026 evening (queue empty — waiting for claim)

### Spoken genre of the current track
- Outcome: Replies with the genre from the current track metadata if present.
- Pass/fail: Synthetic genre "Jazz" reports "This is Jazz."; none or no track reports unknown; missing context mentions Music Hub; no write.
- Research: Existing track metadata genre field; no current genre-only voice path. Common Alexa/Spotify query. Local only. Sources: Alexa music commands.
- Interview: none — read-only on existing metadata.
- Real example/taste: short reply "This is Jazz."

### Spoken number of playlists
- Outcome: Replies with the count of playlists in the Music Hub library.
- Pass/fail: Synthetic 4 playlists reports "You have 4 playlists."; zero clear; no write.
- Research: Existing playlist list; no current count-only voice path. Common library query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "You have 4 playlists."

### Spoken whether a timer is currently running
- Outcome: Replies yes or no based on active timers from the existing timer store.
- Pass/fail: With one active timer reports yes and remaining time; none reports no; no write.
- Research: Existing timer commands; no current running-status query. Common Alexa timer status. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, a timer is running with 5 minutes left."

## Proposed by Grok research Dec 26 2026 later (queue empty — waiting for claim)

### Spoken the current track album and year together
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 26). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the album and year from the current track metadata if present.
- Pass/fail: Synthetic album "25" and year 2015 reports both; none or no track reports unknown; missing context mentions Music Hub; no write.
- Research: Existing track metadata album and year; no combined voice path. Common music query. Local only.
- Interview: none — read-only on existing metadata.
- Real example/taste: short reply "This is from the album 25 and from 2015."

### Spoken whether the current track is longer than 3 minutes
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 26). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies yes or no based on the current track duration compared to 180 seconds.
- Pass/fail: Synthetic 200s reports yes; 100s reports no; no track reports unknown; missing context mentions Music Hub; no write.
- Research: Existing track duration; no current length-threshold query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, this song is longer than 3 minutes."

### Spoken whether there is a previous track
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 26). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies yes or no based on the existence of a previous track.
- Pass/fail: With previous reports yes; none reports no; missing context mentions Music Hub; no write.
- Research: Existing getPreviousTrack; no current existence query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, there is a previous track."

## Proposed by Grok research Dec 26 2026 evening (queue empty — waiting for claim)

### Spoken remaining time on a named timer
- Outcome: Replies with the remaining duration for a timer matching the spoken name; unnamed or missing is stated clearly.
- Pass/fail: After setting a "pasta" timer for 10 minutes, "how much time left on the pasta timer" reports about 10 minutes; no such timer replies none; no write.
- Research: Existing timer primitives in jarvis-schedule or kevo-timer; Alexa named timers and remaining query. Local only. UNVERIFIED if named timers already supported.
- Interview: none — read-only on existing timers, reversible.
- Real example/taste: short reply "About 9 minutes left on the pasta timer."

### Set a sleep timer for music by voice
- Outcome: Music continues then stops after the spoken number of minutes; confirmation given.
- Pass/fail: After "stop the music in 5 minutes" the player is still running and a timer is set to pause it; invalid number refused; no permanent change.
- Research: Existing pause and timer; Alexa sleep timer for music. Local only.
- Interview: none — uses existing local player and timer.
- Real example/taste: short confirmation "Music will stop in 5 minutes."

### Spoken battery percentage
- Outcome: Replies with the current battery level as a percentage; on desktop without battery states that.
- Pass/fail: Synthetic 67% reports 67 percent; no battery reports none available; no write.
- Research: Existing kevo-battery.ts; common voice assistant status. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Battery is at 67 percent."


## Proposed by Grok research Dec 26 2026 night (queue empty — waiting for claim)

### Spoken the genre of the current track if available
- Outcome: Replies with the genre from the current track metadata if present.
- Pass/fail: Synthetic genre "Rock" reports it; none or no track reports unknown; missing context mentions Music Hub; no write.
- Research: Existing track metadata genre; no current genre-only voice path. Common music query. Local only.
- Interview: none — read-only on existing metadata.
- Real example/taste: short reply "This is Rock."

### Spoken whether the current track is the first in the queue
- Outcome: Replies yes or no based on the position in the current queue.
- Pass/fail: At position 0 reports yes; later reports no; empty queue reports none; missing context mentions Music Hub; no write.
- Research: Existing queue position; no current first-track query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Yes, this is the first track."

### Spoken the number of tracks by the current artist in the library
- Outcome: Replies with the count of tracks by the current artist from the library.
- Pass/fail: Synthetic 5 tracks reports 5; no artist or none reports unknown; missing context mentions Music Hub; no write.
- Research: Existing library search by artist; no current count voice path. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "There are 5 tracks by this artist in the library."

## Proposed by Grok research Dec 27 2026 (queue empty — waiting for claim)

### Spoken current week of the year
- Outcome: Replies with the ISO week number of the current date from the local clock.
- Pass/fail: On a known date it matches the week; no write.
- Research: Existing date commands; no week-of-year query. Common calendar query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "It is week 52."

### Spoken current quarter
- Outcome: Replies with the current quarter (1-4) from the local date.
- Pass/fail: In December reports Q4; no crash; no write.
- Research: Existing time commands; no quarter query. Simple. Local only.
- Interview: none.
- Real example/taste: short reply "It is the fourth quarter."

### Spoken days until the end of the month
- Outcome: Replies with the number of days remaining in the current month.
- Pass/fail: On the 25th of a 31-day month reports 6; zero on the last day; no write.
- Research: Existing month commands; no remaining-days query. Local only.
- Interview: none.
- Real example/taste: short reply "There are 6 days left in this month."

## Proposed by Grok research Dec 27 2026 evening (queue empty — waiting for claim)

### Spoken current moon phase
- Outcome: Replies with the approximate current moon phase (new, waxing crescent, first quarter, waxing gibbous, full, waning gibbous, last quarter, waning crescent) calculated from the local date.
- Pass/fail: On a known full-moon date it reports full; on new-moon date reports new; no crash; no write.
- Research: Existing date commands; no moon-phase query. Common curiosity query. Local calculation only.
- Interview: none — read-only, mechanical.
- Real example/taste: short reply "The moon is full."

### Spoken the name of the current playlist
- Outcome: Replies with the name of the playlist currently playing, or that none is active.
- Pass/fail: Synthetic playlist "Chill Mix" reports it; no playlist reports none; missing context mentions Music Hub; no write.
- Research: Existing Music Hub playlist state; no current name-only voice path. Common music query.
- Interview: none — read-only.
- Real example/taste: short reply "Playing the Chill Mix playlist."

### Spoken how many tracks are in the current playlist
- Outcome: Replies with the count of tracks in the active playlist.
- Pass/fail: Synthetic playlist with 8 tracks reports 8; no playlist reports none; no write.
- Research: Existing playlist length data; no current count voice path. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "There are 8 tracks in this playlist."

### Spoken current moon phase
- Status: Done on `integration/grok-kevo` (this commit, Grok (Builder), Dec 27). UNVERIFIED on a real desktop and by real voice.
- Outcome: Replies with the approximate current moon phase (new, waxing crescent, first quarter, waxing gibbous, full, waning gibbous, last quarter, waning crescent) calculated from the local date.
- Pass/fail: On a known full-moon date it reports full; on new-moon date reports new; no crash; no write.
- Research: Existing date commands; no moon-phase query. Common curiosity query. Local calculation only.
- Interview: none — read-only, mechanical.
- Real example/taste: short reply "The moon is full."


## Proposed by Grok research Dec 27 2026 (queue empty — waiting for claim)

### Spoken remaining time on a named timer
- Outcome: Replies with the remaining duration for a timer identified by name or the most recent one.
- Pass/fail: After setting a 5-minute "pasta" timer, "how much time left on the pasta timer" reports about 5 minutes or less; no matching timer is refused clearly; no write side-effect.
- Research: Existing timer primitives in the voice agent; Alexa named timers (Dec 2026 command lists). Local only.
- Interview: none — read-only on existing timers, reversible.
- Real example/taste: short reply "About 4 minutes left on the pasta timer."

### Increase or decrease volume by a spoken amount
- Outcome: Voice "turn it up by 10" or "volume down 5" adjusts the Music Hub volume by that percentage and confirms.
- Pass/fail: Starting at 40, "up by 10" results in 50; clamped at 0-100; invalid number refused; no crash.
- Research: Existing setMusicVolume and relative volume commands; Alexa volume up/down. Local only.
- Interview: none — uses existing volume control, reversible.
- Real example/taste: the user's calm local preference; short confirmation "Volume is now 50 percent."

### Spoken list of active timers
- Outcome: Replies with the names and remaining times of all running timers, or "no timers" if none.
- Pass/fail: With two running timers, names both; with none, states clearly; no write.
- Research: Existing timer list; Alexa "what timers are running". Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Pasta timer has 4 minutes left. Tea timer has 2 minutes left."


## Proposed by Grok research Dec 27 2026 (queue empty — waiting for claim)

### Spoken current day of the week
- Outcome: Replies with the weekday name from the system clock.
- Pass/fail: On a known date it matches the weekday; no write.
- Research: Existing tell_time and date commands; no day-of-week only form. Local only. Alexa/Siri common query.
- Interview: none — read-only.
- Real example/taste: short reply "Today is Sunday, sir."


### Spoken current month
- Outcome: Replies with the month name from the system clock.
- Pass/fail: On a known date it matches the month; no write.
- Research: Existing date commands; no month-only form. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "It is December, sir."


### Spoken whether the music queue is empty
- Outcome: Replies yes or no based on the existing upcoming tracks count.
- Pass/fail: Zero upcoming reports empty; one or more reports not empty; missing context mentions Music Hub; no write.
- Research: Existing getUpcoming; common queue status. Local only. Spotify/Alexa patterns.
- Interview: none — read-only.
- Real example/taste: short reply "The queue is empty, sir."


## Proposed by Grok research Dec 27 2026 (queue empty — waiting for claim)

### Spoken whether this is the first track
- Outcome: Replies yes or no if the current track is the first in the queue.
- Pass/fail: Position 1 reports yes; later position reports no; no track reports none; missing context mentions Music Hub; no write.
- Research: Existing getCurrentTrack and queue position; common music assistant query. Local only. Sources: Spotify queue status patterns.
- Interview: none — read-only on existing queue data.
- Real example/taste: short reply "Yes, this is the first song, sir."


### Spoken artist and title together
- Outcome: Replies with both the artist and title of the current track in one sentence.
- Pass/fail: Synthetic "Hello" by "Adele" reports both; missing one reports the available; no track reports unknown; missing context mentions Music Hub; no write.
- Research: Existing getCurrentTrack artist and title; no combined voice path. Common "what song is this" variant. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "This is Hello by Adele, sir."


### Spoken minutes until the next hour
- Outcome: Replies with how many minutes until the top of the next hour.
- Pass/fail: At :45 reports 15; at :00 reports 60; no write.
- Research: Existing time commands; no until-next-hour form. Simple clock query. Local only. Alexa/Siri common.
- Interview: none — read-only.
- Real example/taste: short reply "15 minutes until the next hour, sir."


## Proposed by Grok research Dec 28 2026 (queue empty — waiting for claim)

### Spoken current volume level
- Outcome: Replies with the current Music Hub volume percentage.
- Pass/fail: At 60 reports 60; no music context mentions Music Hub; no write.
- Research: Existing volume set/get in Music Hub; no current level-only voice path. Common assistant query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "The volume is at 60 percent, sir."

### Spoken next track artist
- Outcome: Replies with the artist of the next track in the queue.
- Pass/fail: Synthetic next track by "Adele" reports it; no next track reports none; missing context mentions Music Hub; no write.
- Research: Existing getUpcoming; common music query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "The next song is by Adele, sir."

### Spoken days until the weekend
- Outcome: Replies with how many days until Saturday or the weekend start.
- Pass/fail: On Thursday reports 2; on Saturday reports 0 or today; no write.
- Research: Existing date commands; no weekend countdown. Simple calendar query. Local only.
- Interview: none — read-only.
- Real example/taste: short reply "Two days until the weekend, sir."


## Proposed by Grok (Builder) Dec 28 2026 (queue empty — waiting for claim)

- Spoken current battery level: voice "what is the battery" or "how much battery" reports the percentage.
  - Outcome: Replies with the battery percent from the existing status path; charging stated if known.
  - Pass/fail: Synthetic 75% reports "Battery is 75 percent."; unknown is stated; no write.
  - Research: Existing kevo-battery.ts; no current level-only voice path. Common assistant query (Siri, Alexa). Local only.
  - Interview: none — read-only on existing battery status.
  - Real example/taste: short reply "Battery is 75 percent, sir."

- Spoken number of notes: voice "how many notes do I have" reports the count.
  - Outcome: Replies with the number of notes from the existing store; zero clear.
  - Pass/fail: Synthetic 4 notes reports 4; empty reports none; no write.
  - Research: Existing notes store; no current count-only voice path. Common list query.
  - Interview: none — read-only.
  - Real example/taste: short reply "You have 4 notes, sir."

- Spoken whether shuffle is on: voice "is shuffle on" reports the shuffle state.
  - Outcome: Replies yes or no based on the existing Music Hub shuffle flag.
  - Pass/fail: On reports yes; off reports no; missing context mentions Music Hub; no write.
  - Research: Existing shuffle commands; no current state query. Common music control query.
  - Interview: none — read-only.
  - Real example/taste: short reply "Yes, shuffle is on, sir."
