/**
 * Kitchen Runner (original): turn a pasted recipe — your own notes, or
 * text you copied from a video/post you watched — into a hands-busy
 * cook-along: ingredient checklist with honest count, one big step at a
 * time, per-step timers, parallel-task cues, and claim checks.
 *
 * Lessons adopted from short-form recipe videos (patterns only, no
 * creator text/quantities copied): show the finished dish first, lay
 * out every ingredient before heat, do the parallel job while something
 * heats, name a sensory doneness cue per step, and never let a
 * "5-ingredient / healthy" headline go uncounted — salt and vanilla
 * are ingredients too, honey is added sugar, and an egg custard needs
 * a temperature, not just "silky".
 *
 * Local only: parsing is deterministic, nothing is fetched or sent.
 */

export interface Ingredient { raw: string; qty: number | null; qtyMax?: number | null; unit: string; name: string }
export interface RecipeStep {
  text: string;
  timerSeconds: number | null;
  /** Upper end when the step gives a range ("20-25 minutes"). */
  timerMaxSeconds: number | null;
  /** Every duration named in the step, in order. */
  timersSeconds: number[];
  parallel: boolean;
  cue: string | null;
}
export interface Recipe {
  title: string;
  servings: number | null;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  claims: ClaimFlag[];
}
export interface ClaimFlag { kind: string; verdict: string; detail: string }

const UNITS = ['cups', 'cup', 'tbsp', 'tablespoons', 'tablespoon', 'tsp', 'teaspoons', 'teaspoon',
  'ml', 'l', 'g', 'kg', 'oz', 'lb', 'pinch', 'cloves', 'clove', 'cans', 'can'];
const FRACTIONS: Record<string, number> = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125 };

export function parseQty(s: string): number | null {
  const t = s.trim();
  if (FRACTIONS[t] != null) return FRACTIONS[t];
  const mixed = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return +mixed[1] + +mixed[2] / +mixed[3];
  const frac = t.match(/^(\d+)\/(\d+)$/);
  if (frac) return +frac[1] / +frac[2];
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) && t !== '' ? n : null;
}

export function parseIngredient(line: string): Ingredient {
  const raw = line.replace(/^[-*•]\s*/, '').replace(/^\d+[.)]\s+/, '').trim();
  const range = raw.match(/^(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)?\s+(.*)$/);
  if (range) {
    const unit = (range[3] ?? '').toLowerCase();
    const ok = UNITS.includes(unit);
    return { raw, qty: parseQty(range[1]), qtyMax: parseQty(range[2]),
      unit: ok ? unit : '', name: (ok ? range[4] : `${range[3] ?? ''} ${range[4]}`).trim() };
  }
  const uniMixed = raw.match(/^(\d+)\s*([½¼¾⅓⅔⅛])\s*([a-zA-Z]+)?\s+(.*)$/);
  if (uniMixed) {
    const unit = (uniMixed[3] ?? '').toLowerCase();
    const ok = UNITS.includes(unit);
    return { raw, qty: +uniMixed[1] + (FRACTIONS[uniMixed[2]] ?? 0),
      unit: ok ? unit : '', name: (ok ? uniMixed[4] : `${uniMixed[3] ?? ''} ${uniMixed[4]}`).trim() };
  }
  const m = raw.match(/^([\d]+(?:[.,]\d+)?(?:\s+\d+\/\d+|\/\d+)?|[½¼¾⅓⅔⅛])\s*([a-zA-Z]+)?\s+(.*)$/);
  if (m) {
    const unit = (m[2] ?? '').toLowerCase();
    if (UNITS.includes(unit)) return { raw, qty: parseQty(m[1]), unit, name: m[3].trim() };
    return { raw, qty: parseQty(m[1]), unit: '', name: `${m[2] ?? ''} ${m[3]}`.trim() };
  }
  return { raw, qty: null, unit: '', name: raw };
}

const SINGULAR: Record<string,string> = {cups:'cup', tablespoons:'tablespoon', teaspoons:'teaspoon', cloves:'clove', cans:'can'};
export function scaleIngredient(ing: Ingredient, factor: number): string {
  if (ing.qty == null || !(factor > 0)) return ing.raw;
  if (factor === 1) return ing.raw;
  const fmt = (n: number) => { const q = Math.round(n * factor * 100) / 100;
    return Number.isInteger(q) ? String(q) : String(q).replace(/0+$/, '').replace(/\.$/, ''); };
  const qty = ing.qtyMax != null ? `${fmt(ing.qty)}-${fmt(ing.qtyMax)}` : fmt(ing.qty);
  let unit = ing.unit;
  if (ing.qtyMax == null && ing.qty * factor <= 1 && SINGULAR[unit]) unit = SINGULAR[unit];
  if (ing.qtyMax == null && ing.qty * factor > 1 && unit === 'cup') unit = 'cups';
  return `${qty}${unit ? ' ' + unit : ''} ${ing.name}`.trim();
}

const TIMER_RE = /(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/gi;
function toSeconds(n: number, unit: string): number {
  const u = unit.toLowerCase();
  return Math.round(n * (u.startsWith('h') ? 3600 : u.startsWith('m') ? 60 : 1));
}
export function stepTimers(text: string): {min: number; max: number}[] {
  const out: {min: number; max: number}[] = [];
  for (const m of text.matchAll(TIMER_RE)) {
    out.push({min: toSeconds(parseFloat(m[1]), m[3]),
      max: toSeconds(parseFloat(m[2] ?? m[1]), m[3])});
  }
  if (!out.length && /\bovernight\b/i.test(text)) out.push({min: 8 * 3600, max: 8 * 3600});
  return out;
}
export function stepTimer(text: string): number | null {
  return stepTimers(text)[0]?.min ?? null;
}

const CUES = ['steaming', 'coats the back of a spoon', 'coats a spoon', 'silky', 'stiff peaks',
  'soft peaks', 'golden', 'bubbly', 'simmer', 'thickens', 'doubled', 'firm', 'fragrant', 'translucent'];
export function stepCue(text: string): string | null {
  const low = text.toLowerCase();
  return CUES.find((c) => low.includes(c)) ?? null;
}

const WORD_NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

export function checkClaims(fullText: string, ingredients: Ingredient[]): ClaimFlag[] {
  const flags: ClaimFlag[] = [];
  const low = fullText.toLowerCase();
  const count = ingredients.length;
  const claimed = low.match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten)[-\s]ingredients?\b/);
  if (claimed && count > 0) {
    const n = WORD_NUM[claimed[1]] ?? parseInt(claimed[1], 10);
    flags.push(n === count
      ? { kind: 'ingredient-count', verdict: 'checks out', detail: `Headline says ${n}; the list really has ${count}, counting salt, vanilla and every small thing.` }
      : { kind: 'ingredient-count', verdict: 'does not add up', detail: `Headline says ${n} ingredients; the list has ${count} once salt, vanilla and sweetener are counted. Trust the list, not the headline.` });
  }
  if (/\bhealthy\b|superfood|guilt[-\s]?free/.test(low)) {
    const rich = ingredients.some((i) => /cream|butter|honey|sugar|syrup/i.test(i.name));
    flags.push({ kind: 'healthy', verdict: rich ? 'treat, not health food' : 'unproven',
      detail: rich
        ? 'Cream/butter and honey or sugar make this a dessert. Honey counts as added sugar (FDA/AHA treat it like table sugar), and heavy cream is mostly saturated fat. Enjoy it as a treat; "healthy" is marketing.'
        : 'Nothing here proves a health claim. Judge by the ingredient list and portion, not the headline.' });
  }
  if (/grandparents|grandma|old[-\s]?fashioned|the way it should be|before.*additives/.test(low)) {
    flags.push({ kind: 'nostalgia', verdict: 'story, not evidence',
      detail: 'A grandparents framing sells simplicity; it does not prove the recipe is old, safer, or better. Fewer additives is real only if the list shows it.' });
  }
  if (/sugar[-\s]?free|no (added )?sugar/.test(low) &&
      ingredients.some((i) => /honey|sugar|syrup|agave|maple/i.test(i.name))) {
    flags.push({ kind: 'sugar-free', verdict: 'does not add up',
      detail: 'Honey, syrup and sugar are all added sugar, whatever the headline calls them. "No refined sugar" is not sugar-free.' });
  }
  if (/high[-\s]?protein|protein[-\s]?packed/.test(low) && !/\d+\s*g(ram)?s?\s*(of\s*)?protein/.test(low)) {
    flags.push({ kind: 'protein', verdict: 'unproven',
      detail: 'A protein claim with no grams per serving stated. Check the quantities: a spoon of powder in a whole dish is not high-protein per portion.' });
  }
  const claimedMins = low.match(/(?:ready|done|total)[^0-9]{0,12}(\d+)\s*(minutes?|mins?)\b/);
  if (claimedMins) {
    const stepMins = Math.round(stepTimers(fullText).reduce((n, t) => n + t.min, 0) / 60);
    if (stepMins > parseInt(claimedMins[1], 10)) {
      flags.push({ kind: 'total-time', verdict: 'does not add up',
        detail: `Headline promises about ${claimedMins[1]} minutes, but the steps' own timers already add up to about ${stepMins} minutes, before prep.` });
    }
  }
  // Pasted numbers are not measured internal temperatures. Even if
  // a recipe names the right target, keep the thermometer reminder.
  for (const t of safetyTempsFor(fullText, ingredients)) {
    const eggCustard = t.food.startsWith('Egg') && /(custard|ice[- ]cream|eggnog|mousse)/.test(low);
    flags.push({ kind: 'food-safety', verdict: 'verify with a thermometer',
      detail: `${t.food}: cook to ${t.fahrenheit}°F (${t.celsius}°C) measured inside the food with a food thermometer (USDA/FDA). A pasted temperature or a sensory cue is not proof that the food reached this target. ${t.note}${eggCustard ? ' Honey: never for babies under 12 months.' : ''}` });
  }
  const categories = fullText + ' ' + ingredients.map((i) => i.name).join(' ');
  if (/\b(beef|pork|lamb|veal|steaks?|tenderloins?|burgers?|meatloaf|meatballs?|(?:ground|minced) meat)\b/i.test(categories)
    && !namedGroundRed(categories) && !namedWholeCut(categories)) {
    flags.push({kind: 'food-safety', verdict: 'verify meat category',
      detail: 'The pasted wording does not identify a meat category clearly enough for a specific target. Verify whether it is a whole cut, ground meat, or poultry against authoritative food-safety guidance.'});
  }
  const missingQty = ingredients.filter((i) => i.qty == null);
  if (count > 0 && missingQty.length > 0) {
    flags.push({ kind: 'quantities', verdict: 'incomplete',
      detail: `${missingQty.length} of ${count} ingredients have no quantity (${missingQty.map((i) => i.name).slice(0, 4).join(', ')}). Short videos often hide amounts behind a comment/app gate — fill them in before you start, not mid-cook.` });
  }
  return flags;
}

/** Parse pasted recipe text. Sections by "Ingredients"/"Steps|Method|Directions"
 *  headers when present; otherwise ingredient-like lines first, then steps. */
export function parseRecipe(text: string, title = 'My recipe'): Recipe {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let mode: 'pre' | 'ing' | 'steps' = 'pre';
  const ingLines: string[] = [], stepLines: string[] = [];
  let foundTitle = '';
  for (const line of lines) {
    if (/^ingredients?\b/i.test(line)) { mode = 'ing'; continue; }
    if (/^(steps?|method|directions?|instructions?)\b/i.test(line)) { mode = 'steps'; continue; }
    if (mode === 'pre' && !foundTitle && line.length < 80 && !/^\d/.test(line)) { foundTitle = line; continue; }
    if (mode === 'ing') ingLines.push(line);
    else if (mode === 'steps') stepLines.push(line.replace(/^\d+[.)]\s*/, ''));
    else if (/^[-*•]/.test(line) || /^[\d½¼¾]/.test(line)) ingLines.push(line);
    else stepLines.push(line.replace(/^\d+[.)]\s*/, ''));
  }
  const ingredients = ingLines.map(parseIngredient).filter((i) => i.name);
  const steps = stepLines.filter((s) => s.length > 2).map((s) => {
    const timers = stepTimers(s);
    return {
      text: s,
      timerSeconds: timers[0]?.min ?? null,
      timerMaxSeconds: timers[0] && timers[0].max !== timers[0].min ? timers[0].max : null,
      timersSeconds: timers.map((t) => t.min),
      parallel: /^(while|meanwhile|at the same time)\b/i.test(s),
      cue: stepCue(s),
    };
  });
  return { title: foundTitle || title, servings: parseServings(text),
    ingredients, steps, claims: checkClaims(text, ingredients) };
}


/** Honest safety temperatures (USDA/FDA), matched to what is cooking.
 *  A sensory cue ("golden", "silky") never replaces a thermometer. */
export interface SafetyTemp { food: string; fahrenheit: number; celsius: number; note: string }
export const SAFETY_TEMPS: (SafetyTemp & {match: RegExp})[] = [
  {food: 'Poultry (whole, pieces, ground)', fahrenheit: 165, celsius: 74, note: 'No rest needed; check the thickest part.', match: /\b(chicken|turkey|duck|poultry)\b/i},
  {food: 'Ground meat', fahrenheit: 160, celsius: 71.1, note: 'Ground beef, pork, lamb and veal; ground poultry requires 165°F. Colour is not proof.', match: /\b((?:ground|minced) (beef|pork|lamb|veal|meat)|burgers?|meatloaf|meatballs?)\b/i},
  {food: 'Whole cuts of beef/pork/lamb/veal', fahrenheit: 145, celsius: 63, note: 'Whole cuts only, not ground meat or poultry. Then rest 3 minutes before cutting.', match: /\b(steaks?|pork chops?|lamb|beef|pork|veal)\b/i},
  {food: 'Fish and shellfish', fahrenheit: 145, celsius: 63, note: 'Opaque or flaky flesh is a cue, not a temperature measurement.', match: /\b(fish|salmon|tuna|shrimp|prawns?)\b/i},
  {food: 'Egg dishes and custards', fahrenheit: 160, celsius: 71.1, note: 'Custard/ice-cream base included; chill custards promptly after cooking.', match: /\b(eggs?|yolks?|custard|eggnog|quiche|frittata)\b/i},
  {food: 'Leftovers and reheats', fahrenheit: 165, celsius: 74, note: 'Check throughout; steaming is a cue, not a temperature measurement.', match: /\b(leftovers?|reheat)\b/i},
];
export const STORAGE_TRUTH =
  'Fridge at or below 40°F (4°C), freezer at 0°F (-18°C). Perishable food ' +
  'left between 40-140°F (4-60°C) for over 2 hours (1 hour above 90°F/32°C) ' +
  'should be thrown out — reheating does not undo every toxin.';
function namedGroundRed(text: string): boolean {
  return /\b(?:ground|minced) (?:beef|pork|lamb|veal)\b/i.test(text);
}
function namedWholeCut(text: string): boolean {
  const withoutGround = text.replace(/\b(?:ground|minced) (?:beef|pork|lamb|veal|meat)(?:\s+(?:steaks?|roasts?|chops?|tenderloins?|whole cuts?))?\b/gi, '');
  return /\b(?:beef|pork|lamb|veal)\s+(?:steaks?|chops?|roasts?|tenderloins?|whole cuts?)\b|\b(?:whole cuts?|steaks?|chops?|tenderloins?)\s+(?:of\s+)?(?:beef|pork|lamb|veal)\b/i.test(withoutGround);
}
export function safetyTempsFor(text: string, ingredients: Ingredient[]): SafetyTemp[] {
  const hay = text + ' ' + ingredients.map((i) => i.name).join(' ');
  const seen = new Set<string>();
  const ground = namedGroundRed(hay), distinctCut = namedWholeCut(hay);
  return SAFETY_TEMPS.filter((t) => t.match.test(hay)
    && (t.food !== 'Ground meat' || ground)
    && (!t.food.startsWith('Whole cuts') || distinctCut)
    && !seen.has(t.food) && seen.add(t.food))
    .map(({food, fahrenheit, celsius, note}) => ({food, fahrenheit, celsius, note}));
}

/** Voice / typed step commands for messy hands. Deterministic words
 *  only; anything else is 'unknown', never guessed into an action. */
export type KitchenCommand = 'next' | 'back' | 'repeat' | 'timer' | 'read' | 'unknown';
export function parseKitchenCommand(raw: string): KitchenCommand {
  const t = String(raw ?? '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^(next|done|done next|next step|finished|continue)$/.test(t)) return 'next';
  if (/^(back|previous|go back|last step)$/.test(t)) return 'back';
  if (/^(repeat|again|say again|repeat that)$/.test(t)) return 'repeat';
  if (/^(timer|start timer|start the timer)$/.test(t)) return 'timer';
  if (/^(read|read it|read aloud|read the step)$/.test(t)) return 'read';
  return 'unknown';
}

export function parseServings(text: string): number | null {
  const m = text.match(/\b(?:serves?|servings?|yield)[:\s]+(\d{1,3})\b/i);
  const n = m ? parseInt(m[1], 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}
export function scaleForServings(recipe: Recipe, wanted: number): number {
  if (!recipe.servings || !(wanted > 0)) return 1;
  return Math.round((wanted / recipe.servings) * 100) / 100;
}

/** Built-in starter: our own generic custard ice cream, honest count (6),
 *  quantities stated, safety temperature included. Not any creator's recipe. */
export const STARTER_RECIPE = `Vanilla custard ice cream (starter)
Ingredients
1 cup whole milk
0.5 cup honey
0.25 tsp fine sea salt
5 egg yolks
2 cups heavy cream, cold
2 tsp vanilla extract
Steps
Heat the milk, honey and salt over medium heat until steaming, not boiling.
While that heats, whisk the egg yolks in a bowl until smooth.
Whisk 1 cup of the warm milk slowly into the yolks to temper them.
Pour everything back into the pan and stir constantly until it coats the back of a spoon and reaches 160°F.
Pour into a bowl set over ice, stir in the vanilla, and chill until cold.
Whip the cold cream to soft peaks, then fold the cold custard through it.
Freeze in a covered dish for 6 hours or overnight, then scoop.`;

/** Runner state machine: one step at a time, messy-hands friendly. */
export class KitchenRunner {
  step = 0;
  done = new Set<number>();
  checked = new Set<number>();
  constructor(public recipe: Recipe) {}
  get total() { return this.recipe.steps.length; }
  get current(): RecipeStep | null { return this.recipe.steps[this.step] ?? null; }
  get finished() { return this.total > 0 && this.done.size >= this.total; }
  next(): boolean {
    if (!this.current) return false;
    this.done.add(this.step);
    if (this.step < this.total - 1) this.step++;
    return true;
  }
  back(): boolean { if (this.step > 0) { this.step--; return true; } return false; }
  toggleIngredient(i: number) { this.checked.has(i) ? this.checked.delete(i) : this.checked.add(i); }
  progress(): string { return `${this.done.size}/${this.total} steps done · ${this.checked.size}/${this.recipe.ingredients.length} ingredients ready`; }
  groceryList(factor = 1): string {
    return this.recipe.ingredients.filter((_, i) => !this.checked.has(i))
      .map((i) => `- ${scaleIngredient(i, factor)}`).join('\n') || '- (everything ready)';
  }
  receipt(factor = 1): string {
    const r = this.recipe;
    return [`# ${r.title}`, '', `Ingredients (${r.ingredients.length}, counted honestly):`,
      ...r.ingredients.map((i) => `- ${scaleIngredient(i, factor)}`), '', 'Steps:',
      ...r.steps.map((s, i) => `${i + 1}. ${s.text}`),
      ...(() => { const temps = safetyTempsFor(r.steps.map((x) => x.text).join(' '), r.ingredients);
        return temps.length ? ['', 'Safety temperatures (USDA/FDA):',
          ...temps.map((t) => `- ${t.food}: ${t.fahrenheit}°F (${t.celsius}°C). ${t.note}`),
          `- ${STORAGE_TRUTH}`] : []; })(),
      ...(r.claims.length ? ['', 'Claim checks:', ...r.claims.map((c) => `- ${c.kind}: ${c.verdict} — ${c.detail}`)] : []),
      '', 'Saved from Kitchen Runner in AnF. Local only; verify quantities and temperatures before cooking.'].join('\n');
  }
}

export function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
}

/** Deadline-based timer: remaining is computed from wall clock, so
 *  background-tab throttling or navigating steps cannot stretch it. */
export class KitchenTimer {
  endAt: number | null = null;
  pausedLeft: number | null = null;
  constructor(public seconds: number) {}
  start(now = Date.now()) { this.endAt = now + (this.pausedLeft != null && this.pausedLeft > 0 ? this.pausedLeft : this.seconds) * 1000; this.pausedLeft = null; }
  pause(now = Date.now()) { if (this.endAt != null) { this.pausedLeft = this.remaining(now); this.endAt = null; } }
  get running() { return this.endAt != null; }
  remaining(now = Date.now()): number {
    if (this.endAt != null) return Math.max(0, Math.ceil((this.endAt - now) / 1000));
    return this.pausedLeft ?? this.seconds;
  }
  get done() { return this.endAt != null && this.remaining() === 0; }
}
