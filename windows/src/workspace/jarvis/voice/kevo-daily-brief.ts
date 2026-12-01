/**
 * Kevo Daily Briefing enhancements.
 * Adds weather to the morning briefing, inspired by Alexa/Siri daily briefs.
 * Uses free Open-Meteo. Local only otherwise.
 */

import { getWeather, formatWeather } from './kevo-weather';

export interface BriefingOptions {
  location?: string;
  includeWeather?: boolean;
}

/** Build a short spoken briefing. */
export async function buildDailyBriefing(opts: BriefingOptions = {}): Promise<string> {
  const parts: string[] = [];
  const now = new Date();
  parts.push(`Good ${now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening'}.`);
  parts.push(`It is ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`);

  if (opts.includeWeather !== false && opts.location) {
    const w = await getWeather(opts.location);
    if (w) parts.push(formatWeather(w));
  }

  parts.push('You have your notes and music ready.');
  return parts.join(' ');
}
