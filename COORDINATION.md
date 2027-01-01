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

## Proposed by Grok (Builder) Dec 30 2026 (queue empty — waiting for claim)

- Spoken time in another city: voice "what time is it in London" or "time in Tokyo" reports the local time there.
  - Outcome: Replies with the time using system timezone data or a free public API with timeout; invalid city is refused clearly.
  - Pass/fail: Request for a known city replies with the offset time; unknown city replies "I do not know the time in that city."; no write to storage.
  - Research: Common feature in Siri, Alexa, Google Assistant (public docs and changelogs 2026). Local computation preferred where possible. Sources: Apple Siri AI capabilities, Amazon Alexa timers and world clock.
  - Interview: none — uses existing time handling, reversible.
  - Real example/taste: short confirmation "It is 3:45 PM in London."

- Set a named timer by voice: voice "set a timer for 10 minutes called tea" starts a timer and confirms the name and duration.
  - Outcome: A timer is created in the existing timer store and the reply names it; duplicate names are refused or overwritten with confirmation.
  - Pass/fail: Synthetic request creates the timer and replies "Timer tea set for 10 minutes."; zero or negative duration refused; no crash if timer service missing.
  - Research: Standard voice assistant capability (Alexa, Siri, Google). Existing timer path in the app if present; otherwise local only. Cite public Alexa timer docs.
  - Interview: none — uses existing timer if available, reversible by cancel.
  - Real example/taste: short "Timer tea set for 10 minutes."

- Spoken next calendar event: voice "what is next on my calendar" or "next appointment" reports the soonest upcoming event title and time.
  - Outcome: Replies with the event from the existing calendar store; none replies "No upcoming events."; no write.
  - Pass/fail: Synthetic calendar with one future event replies with its title and time; empty replies clearly; past events ignored.
  - Research: Common in Siri AI app actions and Google Assistant calendar queries (2026 public docs). Check existing calendar integration in AnF. Local only.
  - Interview: none — read-only on existing data.
  - Real example/taste: short reply "Next is Team meeting at 2 PM."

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

