# Kevo New Capabilities (grok/kevo-new-capabilities)

## What this branch adds and why

Three positive new features for Kevo, inspired by research into leading voice assistants (Siri AI, Gemini/Alexa+, Mycroft/OVOS) and free public APIs/docs. No proprietary code was copied. Features were chosen because they were missing from the current Kevo action set (weather, timers, reminders, music, notes, Wikipedia, etc. already exist).

1. **Stopwatch** (`kevo-stopwatch.ts`): Offline start/pause/reset/lap/status. Assistants commonly support this alongside timers. Pure local state, zero network. Useful for timing tasks without setting a countdown.

2. **News briefing** (`kevo-news.ts`): Spoken top headlines from BBC World RSS (free, documented, no API key). Falls back to local notes if offline. Matches the daily briefing pattern in Siri/Alexa. Keeps data private (no user account).

3. **How long until** (`kevo-how-long.ts`): Computes remaining days/hours until Christmas, New Year, Halloween, tomorrow, or an ISO date. Offline. Common "how long until X" query pattern from public assistant docs.

### Observable differences vs. original assistants
- No on-device multimodal camera awareness (Siri Visual Intelligence).
- News uses public RSS only (no paid news partnerships).
- Stopwatch has no voice wake-word mid-lap (Kevo already has wake word for the whole assistant).
- No smart-home device control (would require additional free APIs like Home Assistant local).

Tests: `kevo-new-features.test.js` covers the three modules.

Ready for review; do not merge to main until approved.
