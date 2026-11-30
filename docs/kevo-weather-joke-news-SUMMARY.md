# AnF / Kevo Feature Branch: grok/kevo-weather-joke-news

## What this branch adds

Three new instant capabilities for Kevo that leading voice assistants (Siri, Alexa, Google/Gemini, OVOS/Mycroft) all have, using only free documented public APIs with no keys required for non-commercial use:

1. **Weather** (`get_weather`): Current conditions and optional tomorrow forecast for any city. Uses Open-Meteo geocoding + forecast APIs (no key, CC BY 4.0). Example: "What's the weather in Nairobi?"

2. **Joke** (`tell_joke`): Random dad joke from icanhazdadjoke.com (free, no key). Example: "Tell me a joke."

3. **News headlines** (`get_news`): Top world headlines from the public BBC RSS feed. Example: "What's in the news?"

## Why

Kevo already covers time, timers, reminders, music, notes, search, units, history, advice, dictionary, currency and shopping lists. Weather, jokes and news are the most common missing instant commands users expect.

All calls are opt-in, keyless and can be gated by the existing ONLINE_LOOKUPS_OFF flag.

## How to integrate

Import the modules and add the three action definitions (see kevo-actions-additions.ts in the local features folder) into KEVO_ACTIONS in kevo-actions.ts. Register natural-language triggers in the voice agent.

## Tests

A simple live-endpoint test is included in the local features folder. Run it before merge.

Never pushed to main.
