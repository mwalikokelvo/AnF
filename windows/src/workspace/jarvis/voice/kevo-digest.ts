/**
 * Morning digest / briefing for Kevo.
 * Combines time, weather (if available), news headlines, shopping list and a positive note.
 * Inspired by Siri / Alexa morning briefings (public behavior only).
 */

export type DigestParts = {
  time?: string;
  weather?: string;
  news?: string;
  shopping?: string;
  advice?: string;
};

export function buildDigest(parts: DigestParts): string {
  const lines: string[] = [];
  lines.push('Good morning. Here is your briefing, sir.');
  if (parts.time) lines.push(parts.time);
  if (parts.weather) lines.push(parts.weather);
  if (parts.news) lines.push(parts.news);
  if (parts.shopping) lines.push(parts.shopping);
  if (parts.advice) lines.push(parts.advice);
  if (lines.length === 1) lines.push('Everything looks quiet. Have a productive day.');
  return lines.join(' ');
}
