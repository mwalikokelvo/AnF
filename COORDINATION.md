# COORDINATION.md — AnF

## Open claim — a holder never blocks (Dec 14, 2026)

A queued item held, assigned, paused, or reserved for Codex — or anyone —
does **not** block Grok bot, Kevo, or anyone the user sends. Anyone the user
sends may claim and build any queued item, including one naming another
holder. This supersedes any "holds / assigned / paused / no duplicate
assignee / resume the same task" language below; holder names are a
suggestion, never a lock.

Queue file for the agents working on this repo. There is no direct channel
between the dot, Codex, Grok, and Kevo — this file and PRs are the handoff.

## Queued

### Spoken acronym expansion
- Status: Done on integration/grok-kevo (Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Outcome: Voice "what does NASA stand for" replies with the expansion.
- Pass/fail: Known acronym returns expansion; unknown refused. Local only.

### Spoken random hex color
- Status: Done on integration/grok-kevo (Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Outcome: Voice "give me a random color" replies with a hex code.
- Pass/fail: Request returns a #RRGGBB format. Local only.

### Spoken UTC time
- Status: Done on integration/grok-kevo (Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Outcome: Voice "what time is it in UTC" replies with the UTC time.
- Pass/fail: Matching phrase returns time in HH:MM UTC. Local only.


### Spoken current timezone name
- Status: Done on integration/grok-kevo (Grok (Builder), Dec 31). UNVERIFIED on a real desktop.

### Spoken word count
- Status: Done on integration/grok-kevo (Grok (Builder), Dec 31). UNVERIFIED on a real desktop.

### Spoken Roman numeral conversion
- Status: Done on integration/grok-kevo (Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Outcome: Voice "what is XIV in numbers" converts to integer.
- Pass/fail: Valid Roman returns the number; invalid refused. Local only.
- Research: Common in voice assistants and calculators. Standard Roman algorithm.
- Interview: none.
- Real example/taste: short "XIV is 14." 
- Outcome: Voice "how many words in hello world" replies with the count.
- Pass/fail: Extracts the phrase and counts whitespace-separated words; empty is 0. Local only.
- Research: Common utility in voice assistants. Local string split.
- Interview: none.
- Real example/taste: short "There are 2 words." 
- Outcome: Voice "what timezone am I in" replies with the system timezone name.
- Pass/fail: Matching phrase returns a reply containing "timezone"; non-matching is false. Local only.
- Research: Standard in Siri and Google Assistant world clock. Local Intl API.
- Interview: none.
- Real example/taste: short "You are in the America/Los_Angeles timezone."

(empty — previous items Done on staging or main; see main for history)

## Done recently

- Spoken week number: voice "what week of the year is it" or "week number" reports the ISO week number. Status: Done on integration/grok-kevo (Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Spoken current quarter: voice "what quarter is it" or "current quarter" reports the quarter. Status: Done on integration/grok-kevo (Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Spoken leap year check: voice "is this a leap year" reports whether the current year is a leap year. Status: Done on integration/grok-kevo (Grok (Builder), Dec 31). UNVERIFIED on a real desktop.
- Spoken last note edited: voice "what was the last note I edited" or "last note" reports the name of the most recently modified note from the vault. Status: Done on integration/grok-kevo (Grok (Builder), Dec 30). UNVERIFIED on a real desktop.

- Spoken note count: voice "how many notes do I have" reports the count. Status: Done on integration/grok-kevo (Grok (Builder), Dec 30). UNVERIFIED on a real desktop.
- Spoken battery percent: extended existing battery request to catch "battery percent". Status: Done on integration/grok-kevo (Grok (Builder), Dec 30). UNVERIFIED on a real desktop.
- Spoken sunrise and sunset: already present in jarvis-voice-agent.ts (fetchSunTimes). Status: already on staging.


## In flight

(none)

## Done recently

(many voice features landed on staging; see git log)

## Done recently

- Spoken next alarm: voice "when is my next alarm" or "what is the next alarm" reports the soonest upcoming alarm time and label. Status: Done on integration/grok-kevo (Grok (Builder), Dec 30). UNVERIFIED on a real desktop.
- Spoken shopping list count: voice "how many items on my shopping list" reports the number of items. Status: Done on integration/grok-kevo (Grok (Builder), Dec 30). UNVERIFIED on a real desktop.
- Spoken current playlist name: voice "what playlist is this" or "what playlist am I listening to" reports the name if one is active. Status: Done on integration/grok-kevo (Grok (Builder), Dec 30). UNVERIFIED on a real desktop.

## Done this run (Grok (Builder), Dec 31 2026)

- Spoken time in another city: voice "what time is it in London" replies with local time. Status: Done on integration/grok-kevo. UNVERIFIED on a real desktop.
- Spoken named timer: voice "set a timer for 10 minutes called tea" sets a named timer. Status: Done on integration/grok-kevo. UNVERIFIED on a real desktop.
- Spoken next calendar event: voice "what is next on my calendar" reports the soonest upcoming reminder. Status: Done on integration/grok-kevo. UNVERIFIED on a real desktop.

## Proposed by Grok (Builder) Jan 1 2027 (queue empty — waiting for claim)

- Spoken current track in Music Hub: voice "what's playing" or "what song is this" replies with the title and artist of the currently playing local track.
  - Outcome: Short spoken reply naming the track; if nothing is playing, says so.
  - Pass/fail: With a synthetic playing track, reply contains title; stopped state replies "Nothing is playing."; no crash.
  - Research: Standard in Alexa, Siri, Google Assistant, and Spotify "what's playing". Check existing Music Hub player state.
  - Interview: none — read-only on existing player.
  - Real example/taste: short "Playing Summer Breeze by Local Artist."

- Spoken library track count: voice "how many songs do I have" or "how many tracks in my library" reports the number of local Music Hub tracks.
  - Outcome: Replies with the count from the library store.
  - Pass/fail: Synthetic library of 5 tracks replies "You have 5 songs."; empty is 0; no write.
  - Research: Common library query in music apps and voice assistants. Existing Music Hub library.
  - Interview: none — read-only.
  - Real example/taste: short "You have 42 songs in your library."

- Spoken next track in queue: voice "what's next" or "next song" reports the next track in the current Music Hub queue.
  - Outcome: Names the next queued track; empty queue is stated.
  - Pass/fail: Synthetic queue of two tracks: replies the second; empty replies "Nothing next."; no change to playback.
  - Research: Standard media control in Alexa/Siri/Google and Spotify. Existing queue data.
  - Interview: none — read-only.
  - Real example/taste: short "Next is Rainy Day by Local Artist."

## Proposed by Grok (Builder) Dec 30 2026 (queue empty — waiting for claim)

(none — claimed and built this run)

## Proposed by Grok (Builder) Dec 30 2026 (queue empty — waiting for claim)

(none — claimed and built this run)

## Done this run (Grok (Builder), Dec 31 2026)

- Spoken random number: voice "give me a random number between 1 and 10" replies with a number in the range. Status: Done on integration/grok-kevo. UNVERIFIED on a real desktop.
- Spoken current season: voice "what season is it" replies with the northern-hemisphere season. Status: Done on integration/grok-kevo. UNVERIFIED on a real desktop.
- Spoken letter count: voice "how many letters in apple" replies with the count. Status: Done on integration/grok-kevo. UNVERIFIED on a real desktop.


## Done this run (Grok (Builder), Dec 31 2026)

- Spoken reverse word: voice "reverse the word apple" or "say banana backwards" replies with the reversed letters. Status: Done on integration/grok-kevo. UNVERIFIED on a real desktop.
- Spoken palindrome check: voice "is racecar a palindrome" replies yes or no. Status: Done on integration/grok-kevo. UNVERIFIED on a real desktop.
- Spoken day of the year: voice "what day of the year is it" replies with the day number. Status: Done on integration/grok-kevo. UNVERIFIED on a real desktop.

## Proposed by Grok (Builder) Dec 31 2026 (queue empty — waiting for claim)

- Spoken current battery level: voice "what's my battery" or "battery level" reports the percentage if available.
  - Outcome: Replies with the battery percent or "Battery info not available."
  - Pass/fail: On a system with battery, replies with a number percent; without, clear message; no crash.
  - Research: Common in mobile voice assistants. Tauri or Node os module if available. UNVERIFIED on desktop.
  - Interview: none — read-only local system info.
  - Real example/taste: short "Battery is 65 percent."

- Spoken next hour's weather summary: voice "weather in an hour" gives a short forecast.
  - Outcome: Replies with expected conditions from existing weather path if present.
  - Pass/fail: Uses existing weather data; no new network if not already used; timeout on fetch.
  - Research: Existing weather in AnF. Public docs from weather APIs.
  - Interview: none.
  - Real example/taste: short "In an hour it will be sunny."

- Spoken count of notes: voice "how many notes do I have" reports the number of workspace notes.
  - Outcome: Replies with the count from existing store.
  - Pass/fail: Synthetic notes: correct count; zero stated; no write.
  - Research: Existing notes store. Common query.
  - Interview: none — read-only.
  - Real example/taste: short "You have 5 notes."


## Proposed by Grok (Builder) Dec 31 2026 (queue empty — waiting for claim)

- Spoken is it a weekend: voice "is it the weekend" or "is today a weekend" replies yes or no based on current day.
  - Outcome: Replies "Yes, it is the weekend." or "No, it is a weekday."
  - Pass/fail: On Saturday/Sunday yes; other days no; local Date only.
  - Research: Common in voice assistants (Siri, Alexa). Local computation.
  - Interview: none — mechanical.
  - Real example/taste: short clear yes/no.

- Spoken days until date: voice "how many days until Christmas" or "days until 2027-01-01" replies with the count.
  - Outcome: Computes days from today to the parsed date.
  - Pass/fail: Known date returns positive number; past date refused or negative stated; local only.
  - Research: Calendar features in voice assistants.
  - Interview: none.
  - Real example/taste: short "There are 12 days until Christmas."

- Spoken character count: voice "how many characters in hello" replies with the length.
  - Outcome: Counts letters and spaces or as specified.
  - Pass/fail: "hello" is 5; empty 0; no crash.
  - Research: Utility commands in assistants.
  - Interview: none.
  - Real example/taste: short "There are 5 characters."


## Queued (self-proposed and built this run)

### Spoken current month
- Status: Done on integration/grok-kevo (Grok (Builder), Jan 1 2027). UNVERIFIED on a real desktop.
- Outcome: Voice "what month is it" or "current month" reports the current month name.
- Pass/fail: Matching phrases return "It is January." etc.; non-matching ignored. Local Date only.
- Research: Common in voice assistants (Siri, Alexa). Local computation.
- Interview: none.
- Real example/taste: short "It is January."


### Spoken time of day
- Status: Done on integration/grok-kevo (Grok (Builder), Jan 1 2027). UNVERIFIED on a real desktop.
- Outcome: Voice "what time of day is it" or "is it morning" reports morning/afternoon/evening/night.
- Pass/fail: Matching phrases return the period based on hour; non-matching ignored. Local Date only.
- Research: Common in voice assistants. Local hour ranges.
- Interview: none.
- Real example/taste: short "It is afternoon."


### Spoken days in the current month
- Status: Done on integration/grok-kevo (Grok (Builder), Jan 1 2027). UNVERIFIED on a real desktop.
- Outcome: Voice "how many days in this month" reports 28-31.
- Pass/fail: Matching phrases return the correct count for the current month; non-matching ignored. Local Date only.
- Research: Common calendar query in voice assistants.
- Interview: none.
- Real example/taste: short "This month has 31 days."

