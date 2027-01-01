/**
 * Voice "give me a random color" or "random hex color" replies with a hex code.
 * Local only.
 */

export function isHexColorRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim().replace(/^kevo[\s,]+/, '');
  return /^(?:give me a )?random (?:hex )?color$/.test(said) || /^(?:random hex|hex color|give me a color)$/.test(said);
}

export function randomHexColor(): string {
  const hex = Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');
  return `#${hex.toUpperCase()}`;
}

export function spokenHexColor(): string {
  return `A random color is ${randomHexColor()}.`;
}
