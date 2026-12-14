/**
 * Offline unit conversion for Kevo.
 * Supports common length, mass, volume and temperature conversions without network.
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
  kilo: 1000,
  kilos: 1000,
  oz: 28.349523125,
  ounce: 28.349523125,
  ounces: 28.349523125,
  lb: 453.59237,
  pound: 453.59237,
  pounds: 453.59237,
};

/**
 * Volume, in millilitres. US customary measures by default: a US cup is 236.588 ml, a US pint 473.176 ml
 * (2 cups), a US quart 946.353 ml, a US gallon 3.785412 l, a US fluid ounce 29.5735 ml, a US teaspoon
 * 4.92892 ml and a US tablespoon 14.7868 ml. The UK (imperial) pint (568.261 ml), quart, gallon
 * (4.54609 l) and fluid ounce (28.4131 ml) are larger; "imperial"/"UK" is not understood yet.
 * Plain "ounce(s)" stays a weight (MASS).
 */
const VOLUME: Record<string, number> = {
  ml: 1,
  milliliter: 1,
  millilitre: 1,
  milliliters: 1,
  millilitres: 1,
  l: 1000,
  liter: 1000,
  litre: 1000,
  liters: 1000,
  litres: 1000,
  cup: 236.5882365,
  cups: 236.5882365,
  pt: 473.176473,
  pint: 473.176473,
  pints: 473.176473,
  qt: 946.352946,
  quart: 946.352946,
  quarts: 946.352946,
  gal: 3785.411784,
  gallon: 3785.411784,
  gallons: 3785.411784,
  'fl oz': 29.5735295625,
  'fluid ounce': 29.5735295625,
  'fluid ounces': 29.5735295625,
  tsp: 4.92892159375,
  teaspoon: 4.92892159375,
  teaspoons: 4.92892159375,
  tbsp: 14.78676478125,
  tablespoon: 14.78676478125,
  tablespoons: 14.78676478125,
};

const TEMPERATURE: Record<string, 'c' | 'f' | 'k'> = { c: 'c', celsius: 'c', centigrade: 'c', f: 'f', fahrenheit: 'f', k: 'k', kelvin: 'k' };

const own = <T>(table: Record<string, T>, key: string): T | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);

/** "Kilometres", "degrees Celsius", "lbs" and "inches" to the keys above. */
function normalize(unit: string): string {
  const word = unit.toLowerCase().trim().replace(/^degrees?\s+/, '').replace(/\.$/, '');
  if (own(LENGTH, word) || own(MASS, word) || own(VOLUME, word) || own(TEMPERATURE, word)) return word;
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
  const fromVol = own(VOLUME, from);
  const toVol = own(VOLUME, to);
  if (fromVol && toVol) {
    const result = (value * fromVol) / toVol;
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

  return { ok: false, speech: `I do not know how to convert ${fromRaw} to ${toRaw} yet. Try metres, feet, kilograms, pounds, litres, cups, or Celsius and Fahrenheit.` };
}

const SMALL: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const WORD = [...Object.keys(SMALL), ...Object.keys(TENS), 'hundred', 'thousand'].join('|');
const NUMBER = `(-?\\d+(?:\\.\\d+)?|minus \\d+(?:\\.\\d+)?|(?:minus )?(?:(?:${WORD}|a|an)(?:[ -](?:and[ -])?(?:${WORD}|a|an))*|half(?: an?)?))`;
const UNIT = "((?:degrees? )?(?:(?:fl\\.?|fluid) )?[a-z]+)";

/** A spelled-out amount to a number, or NaN: "five", "twenty five", "twenty-five", "a hundred", "two hundred and five", "a", "half a". */
export function spokenNumber(raw: string): number {
  const text = raw.trim().toLowerCase();
  if (/^(?:minus )?-?\d/.test(text)) return Number(text.replace(/^minus /, '-'));
  if (/^half(?: an?)?$/.test(text)) return 0.5;
  const words = text.replace(/-/g, ' ').split(/\s+/).filter((w) => w && w !== 'and');
  const negative = words[0] === 'minus';
  if (negative) words.shift();
  let total = 0, current = 0, seen = false;
  for (const w of words) {
    if (w === 'a' || w === 'an') current += 1;
    else if (Object.hasOwn(SMALL, w)) current += SMALL[w];
    else if (Object.hasOwn(TENS, w)) current += TENS[w];
    else if (w === 'hundred') current = (current || 1) * 100;
    else if (w === 'thousand') { total += (current || 1) * 1000; current = 0; }
    else return NaN;
    seen = true;
  }
  if (!seen) return NaN;
  return (negative ? -1 : 1) * (total + current);
}


/**
 * A spoken conversion, or null: "convert 5 km to miles", "change 10 pounds into kilograms",
 * "what is 100 fahrenheit in celsius", "5 km in miles", "how many miles in 5 km",
 * "how many feet are in 3 metres", and spelled-out amounts ("five km to miles", "half a litre in cups"). Only units convertUnits knows are taken, so
 * "convert 100 dollars to euros" and "how many people live in 5 cities" are left for the rest of Kevo.
 */
export function parseConversionRequest(lower: string): ConversionResult | null {
  const said = lower
    .replace(/[.!?]+$/, '')
    .trim()
    .replace(/^kevo[\s,]+/, '')
    .replace(/^(?:(?:can|could|would|will) you(?: please)?|please)[\s,]+/, '')
    .replace(/[\s,]+(?:please|kevo|for me)$/, '');
  const num = (raw: string) => spokenNumber(raw);
  const forward = new RegExp(`^(?:(?:convert|change)|(?:what is|what's|how much is))? ?${NUMBER} ?${UNIT} (?:to|into|in|in to) ${UNIT}$`).exec(said);
  const backward = new RegExp(`^how many ${UNIT} (?:are |is )?(?:in|there in|are there in|is there in) ${NUMBER} ?${UNIT}$`).exec(said);
  let value: number, from: string, to: string;
  if (forward) [value, from, to] = [num(forward[1]), forward[2], forward[3]];
  else if (backward) [value, from, to] = [num(backward[2]), backward[3], backward[1]];
  else return null;
  const result = convertUnits(value, from, to);
  return result.ok ? result : null;
}
