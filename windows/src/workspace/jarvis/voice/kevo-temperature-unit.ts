/**
 * Temperature unit by voice: "use Fahrenheit", "use Celsius",
 * "what temperature unit are you using".
 *
 * Until now the unit came only from the device language (en-US meant
 * Fahrenheit, everything else Celsius), so a user travelling or simply
 * preferring the other unit had no way to say so. The spoken choice is
 * kept on this device and wins over the language default; "use my
 * device language" clears it back to the default.
 */
const STORAGE_KEY = 'anf-kevo-temperature-unit';

export type TemperatureUnit = 'fahrenheit' | 'celsius';

let memoryUnit: TemperatureUnit | null = null;
let storageWriteFailed = false;

export function storedTemperatureUnit(): TemperatureUnit | null {
  if (storageWriteFailed) return memoryUnit;
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'fahrenheit' || saved === 'celsius') return saved;
    }
  } catch {}
  return memoryUnit;
}

function store(unit: TemperatureUnit | null): void {
  memoryUnit = unit;
  try {
    if (typeof localStorage !== 'undefined') {
      if (unit) localStorage.setItem(STORAGE_KEY, unit);
      else localStorage.removeItem(STORAGE_KEY);
      storageWriteFailed = false;
    }
  } catch {
    storageWriteFailed = true;
  }
}

/** Fahrenheit when the user said so, else the device-language default. */
export function useFahrenheit(language: string | undefined): boolean {
  const stored = storedTemperatureUnit();
  if (stored) return stored === 'fahrenheit';
  return /-US$/i.test(language || '');
}

const CHANGE = /^(?:use|switch to|change to|set (?:the )?(?:temperature )?unit to|give me (?:the )?weather in|temperatures? in)\s+(fahrenheit|celsius|centigrade)$/i;
const QUERY = /^(?:what|which) temperature unit (?:are you using|do you use|is set)$/i;
const RESET = /^(?:use|follow) (?:my )?(?:device )?language(?: for temperatures?)?$/i;

/**
 * Handles one spoken temperature-unit phrase. Returns the spoken reply,
 * or null when the phrase is not about the unit (caller keeps routing).
 */
export function temperatureUnitReply(text: string, language?: string, dryRun = false): string | null {
  const clean = String(text || '')
    .trim()
    .replace(/[.!?]+$/, '')
    .replace(/^(?:(?:can|could|would|will) you(?:\s+please)?|please)[\s,]+/i, '')
    .replace(/[\s,]+please$/i, '')
    .trim();
  const change = CHANGE.exec(clean);
  if (change) {
    const unit: TemperatureUnit = /fahrenheit/i.test(change[1]) ? 'fahrenheit' : 'celsius';
    if (!dryRun) store(unit);
    return `Temperatures in ${unit === 'fahrenheit' ? 'Fahrenheit' : 'Celsius'} from now on, sir.`;
  }
  if (RESET.test(clean)) {
    if (!dryRun) store(null);
    const back = dryRun ? /-US$/i.test(language || '') : useFahrenheit(language);
    return `Back to your device language for temperatures, sir: ${back ? 'Fahrenheit' : 'Celsius'}.`;
  }
  if (QUERY.test(clean)) {
    const stored = storedTemperatureUnit();
    const unit = useFahrenheit(language) ? 'Fahrenheit' : 'Celsius';
    return stored
      ? `You asked for ${unit}, sir, so that is what I use.`
      : `${unit}, sir, from your device language. Say "use ${unit === 'Fahrenheit' ? 'Celsius' : 'Fahrenheit'}" to change it.`;
  }
  return null;
}
