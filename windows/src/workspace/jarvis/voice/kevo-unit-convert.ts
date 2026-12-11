/**
 * Offline unit conversion for Kevo.
 * Supports common length, mass and temperature conversions without network.
 * Ideas from open voice assistants (Mycroft/OVOS convert_measurement skill).
 */

export interface ConversionResult {
  ok: boolean;
  speech: string;
  value?: number;
  from?: string;
  to?: string;
}

const LENGTH: Record<string, number> = {
  mm: 0.001,
  millimeter: 0.001,
  millimetre: 0.001,
  cm: 0.01,
  centimeter: 0.01,
  centimetre: 0.01,
  m: 1,
  meter: 1,
  metre: 1,
  km: 1000,
  kilometer: 1000,
  kilometre: 1000,
  in: 0.0254,
  inch: 0.0254,
  inches: 0.0254,
  ft: 0.3048,
  foot: 0.3048,
  feet: 0.3048,
  yd: 0.9144,
  yard: 0.9144,
  yards: 0.9144,
  mi: 1609.344,
  mile: 1609.344,
  miles: 1609.344,
};

const MASS: Record<string, number> = {
  mg: 0.001,
  milligram: 0.001,
  milligrams: 0.001,
  g: 1,
  gram: 1,
  grams: 1,
  kg: 1000,
  kilogram: 1000,
  kilograms: 1000,
  oz: 28.349523125,
  ounce: 28.349523125,
  ounces: 28.349523125,
  lb: 453.59237,
  pound: 453.59237,
  pounds: 453.59237,
};

const TEMPERATURE: Record<string, 'c' | 'f' | 'k'> = { c: 'c', celsius: 'c', centigrade: 'c', f: 'f', fahrenheit: 'f', k: 'k', kelvin: 'k' };

const own = <T>(table: Record<string, T>, key: string): T | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);

/** "Kilometres", "degrees Celsius", "lbs" and "inches" to the keys above. */
function normalize(unit: string): string {
  const word = unit.toLowerCase().trim().replace(/^degrees?\s+/, '').replace(/\.$/, '');
  if (own(LENGTH, word) || own(MASS, word) || own(TEMPERATURE, word)) return word;
  if (word.endsWith('es') && own(LENGTH, word.slice(0, -2))) return word.slice(0, -2);
  if (word.endsWith('s')) return word.slice(0, -1);
  return word;
}

function say(n: number): string {
  return String(n).replace(/\.0+$/, '');
}

export function convertUnits(value: number, fromRaw: string, toRaw: string): ConversionResult {
  const from = normalize(fromRaw);
  const to = normalize(toRaw);
  if (!Number.isFinite(value)) {
    return { ok: false, speech: 'I need a number to convert.' };
  }

  // Temperature special case
  const tempFrom = own(TEMPERATURE, from);
  const tempTo = own(TEMPERATURE, to);
  if (tempFrom && tempTo) {
    let celsius: number;
    if (tempFrom === 'c') celsius = value;
    else if (tempFrom === 'f') celsius = (value - 32) * 5 / 9;
    else celsius = value - 273.15;
    let result: number;
    if (tempTo === 'c') result = celsius;
    else if (tempTo === 'f') result = celsius * 9 / 5 + 32;
    else result = celsius + 273.15;
    const rounded = Math.round(result * 100) / 100;
    return {
      ok: true,
      value: rounded,
      from: fromRaw,
      to: toRaw,
      speech: `${say(value)} ${fromRaw} is ${say(rounded)} ${toRaw}.`,
    };
  }

  // Length or mass
  const fromLen = own(LENGTH, from);
  const toLen = own(LENGTH, to);
  if (fromLen && toLen) {
    const result = (value * fromLen) / toLen;
    const rounded = Math.round(result * 1000) / 1000;
    return {
      ok: true,
      value: rounded,
      from: fromRaw,
      to: toRaw,
      speech: `${say(value)} ${fromRaw} is ${say(rounded)} ${toRaw}.`,
    };
  }
  const fromMass = own(MASS, from);
  const toMass = own(MASS, to);
  if (fromMass && toMass) {
    const result = (value * fromMass) / toMass;
    const rounded = Math.round(result * 1000) / 1000;
    return {
      ok: true,
      value: rounded,
      from: fromRaw,
      to: toRaw,
      speech: `${say(value)} ${fromRaw} is ${say(rounded)} ${toRaw}.`,
    };
  }

  return { ok: false, speech: `I do not know how to convert ${fromRaw} to ${toRaw} yet. Try metres, feet, kilograms, pounds, or Celsius and Fahrenheit.` };
}

const NUMBER = '(-?\\d+(?:\\.\\d+)?|minus \\d+(?:\\.\\d+)?)';
const UNIT = "((?:degrees? )?[a-z]+)";

/**
 * A spoken conversion, or null: "convert 5 km to miles", "change 10 pounds into kilograms",
 * "what is 100 fahrenheit in celsius", "5 km in miles", "how many miles in 5 km",
 * "how many feet are in 3 metres". Only units convertUnits knows are taken, so
 * "convert 100 dollars to euros" and "how many people live in 5 cities" are left for the rest of Kevo.
 */
export function parseConversionRequest(lower: string): ConversionResult | null {
  const said = lower
    .replace(/[.!?]+$/, '')
    .trim()
    .replace(/^kevo[\s,]+/, '')
    .replace(/^(?:(?:can|could|would|will) you(?: please)?|please)[\s,]+/, '')
    .replace(/[\s,]+(?:please|kevo|for me)$/, '');
  const num = (raw: string) => Number(raw.replace(/^minus /, '-'));
  const forward = new RegExp(`^(?:(?:convert|change)|(?:what is|what's|how much is))? ?${NUMBER} ?${UNIT} (?:to|into|in|in to) ${UNIT}$`).exec(said);
  const backward = new RegExp(`^how many ${UNIT} (?:are |is )?(?:in|there in|are there in|is there in) ${NUMBER} ?${UNIT}$`).exec(said);
  let value: number, from: string, to: string;
  if (forward) [value, from, to] = [num(forward[1]), forward[2], forward[3]];
  else if (backward) [value, from, to] = [num(backward[2]), backward[3], backward[1]];
  else return null;
  const result = convertUnits(value, from, to);
  return result.ok ? result : null;
}
