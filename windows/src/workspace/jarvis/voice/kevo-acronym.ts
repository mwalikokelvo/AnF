/**
 * Voice "what does NASA stand for" or "expand URL" gives a short expansion.
 * Local map of common ones. Unknown is refused.
 */

const ACRONYMS: Record<string, string> = {
  nasa: 'National Aeronautics and Space Administration',
  url: 'Uniform Resource Locator',
  html: 'HyperText Markup Language',
  css: 'Cascading Style Sheets',
  json: 'JavaScript Object Notation',
  api: 'Application Programming Interface',
  ai: 'Artificial Intelligence',
  usb: 'Universal Serial Bus',
  wifi: 'Wireless Fidelity',
  gps: 'Global Positioning System',
  pdf: 'Portable Document Format',
  cpu: 'Central Processing Unit',
  ram: 'Random Access Memory',
  ssd: 'Solid State Drive',
  os: 'Operating System',
};

export function parseAcronymRequest(lower: string): string | null {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  const m = /^(?:what does |expand |what is )\s*([a-z]{2,6})(?:\s+(?:stand for|mean|expansion))?$/i.exec(said);
  return m ? m[1].toLowerCase() : null;
}

export function spokenAcronym(acronym: string): string {
  const exp = ACRONYMS[acronym.toLowerCase()];
  return exp ? `${acronym.toUpperCase()} stands for ${exp}.` : `I do not know what ${acronym.toUpperCase()} stands for.`;
}
