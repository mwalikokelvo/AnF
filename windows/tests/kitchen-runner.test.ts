import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KitchenRunner, STARTER_RECIPE, formatTimer, parseIngredient, parseKitchenCommand,
  parseRecipe, safetyTempsFor, scaleForServings, scaleIngredient, stepTimer, stepTimers,
} from '../src/workspace/kitchen-runner.js';

const VIDEO_STYLE = `The ice cream your grandparents used to eat — just 5 ingredients, healthy!
Ingredients
whole milk
honey
sea salt
5 egg yolks
heavy cream
vanilla extract
Steps
Heat milk, honey and sea salt until steaming.
While that cooks, whisk 5 egg yolks until smooth.
Whisk 1 cup warm milk into the eggs, pour back, stir until silky.
Chill over ice, add vanilla, whip cream to stiff peaks, fold together.
Freeze for 6 hours or overnight.`;

test('honest count catches a 5-ingredient headline hiding salt and vanilla', () => {
  const r = parseRecipe(VIDEO_STYLE);
  assert.equal(r.ingredients.length, 6);
  const count = r.claims.find((c) => c.kind === 'ingredient-count');
  assert.equal(count?.verdict, 'does not add up');
});

test('healthy, nostalgia, egg-temperature and missing-quantity flags all fire', () => {
  const kinds = parseRecipe(VIDEO_STYLE).claims.map((c) => c.kind);
  for (const k of ['healthy', 'nostalgia', 'food-safety', 'quantities']) assert.ok(kinds.includes(k), k);
  const safety = parseRecipe(VIDEO_STYLE).claims.find((c) => c.kind === 'food-safety');
  assert.match(safety!.detail, /160°F/);
});

test('starter is honest: 6 ingredients, quantities, temperature, thermometer reminder only', () => {
  const r = parseRecipe(STARTER_RECIPE);
  assert.equal(r.ingredients.length, 6);
  assert.ok(r.ingredients.every((i) => i.qty != null));
  assert.deepEqual(r.claims.map(c => [c.kind, c.verdict]), [['food-safety', 'verify with a thermometer']]);
  assert.match(r.claims[0].detail, /160°F .*71\.1°C.*measured inside the food/);
  assert.ok(r.steps.some((s) => s.parallel));
  assert.ok(r.steps.some((s) => s.timerSeconds === 6 * 3600));
  assert.ok(r.steps.some((s) => s.cue === 'steaming'));
});

test('quantities parse and scale, fractions included', () => {
  assert.equal(parseIngredient('1 1/2 cups milk').qty, 1.5);
  assert.equal(parseIngredient('½ cup honey').qty, 0.5);
  assert.equal(scaleIngredient(parseIngredient('2 cups cream'), 0.5), '1 cup cream');
  assert.equal(scaleIngredient(parseIngredient('5 egg yolks'), 2), '10 egg yolks');
  assert.equal(scaleIngredient(parseIngredient('salt to taste'), 2), 'salt to taste');
});

test('timers: minutes, hours, overnight, none', () => {
  assert.equal(stepTimer('Bake 25 minutes'), 1500);
  assert.equal(stepTimer('Freeze 6 hours'), 21600);
  assert.equal(stepTimer('Rest overnight'), 28800);
  assert.equal(stepTimer('Stir well'), null);
  assert.equal(formatTimer(21600), '6:00:00');
  assert.equal(formatTimer(90), '1:30');
});

test('runner walks steps, tracks checklist, grocery list shrinks', () => {
  const run = new KitchenRunner(parseRecipe(STARTER_RECIPE));
  assert.equal(run.total, 7);
  run.toggleIngredient(0); run.toggleIngredient(1);
  assert.match(run.progress(), /2\/6 ingredients ready/);
  assert.ok(!run.groceryList().includes('whole milk'));
  while (!run.finished) run.next();
  assert.equal(run.done.size, 7);
  assert.ok(run.back());
  assert.match(run.receipt(), /Ingredients \(6, counted honestly\)/);
});

test('unsectioned paste still splits ingredients from steps', () => {
  const r = parseRecipe('Toast\n- 2 slices bread\n- 1 tbsp butter\nToast the bread until golden.\nButter it and eat.');
  assert.equal(r.ingredients.length, 2);
  assert.equal(r.steps.length, 2);
});

test('timer ranges and multiple timers per step', () => {
  assert.deepEqual(stepTimers('Bake 20-25 minutes, rest 10 minutes'),
    [{min: 1200, max: 1500}, {min: 600, max: 600}]);
  const r = parseRecipe('Soup\nIngredients\n1 chicken\nSteps\nSimmer 20-25 minutes.');
  assert.equal(r.steps[0].timerSeconds, 1200);
  assert.equal(r.steps[0].timerMaxSeconds, 1500);
});

test('safety temperatures matched to the food, always include thermometer reminder', () => {
  const r = parseRecipe('Roast\nIngredients\n1 whole chicken\nSteps\nRoast until golden, about 1 hour.');
  const temps = safetyTempsFor('roast chicken', r.ingredients);
  assert.equal(temps[0].fahrenheit, 165);
  assert.ok(r.claims.some((c) => c.kind === 'food-safety' && /165°F/.test(c.detail)));
  const ok = parseRecipe('Roast\nIngredients\n1 whole chicken\nSteps\nRoast to 165°F in the thickest part.');
  assert.ok(ok.claims.some((c) => c.verdict === 'verify with a thermometer' && /165°F/.test(c.detail)));
  assert.match(new KitchenRunner(ok).receipt(), /A pasted temperature or a sensory cue is not proof/);
  assert.match(new KitchenRunner(r).receipt(), /Safety temperatures \(USDA\/FDA\)/);
});

test('sugar-free, protein and total-time claims checked', () => {
  const r = parseRecipe('Sugar-free high-protein bars, ready in 10 minutes!\nIngredients\n1 cup honey\n2 cups oats\nSteps\nBake 30 minutes. Chill 20 minutes.');
  const kinds = r.claims.map((c) => c.kind);
  for (const k of ['sugar-free', 'protein', 'total-time']) assert.ok(kinds.includes(k), k);
});

test('voice commands are exact words, never guessed', () => {
  assert.equal(parseKitchenCommand('Next'), 'next');
  assert.equal(parseKitchenCommand('done — next!'), 'next');
  assert.equal(parseKitchenCommand('go back'), 'back');
  assert.equal(parseKitchenCommand('repeat that'), 'repeat');
  assert.equal(parseKitchenCommand('start the timer'), 'timer');
  assert.equal(parseKitchenCommand('order pizza'), 'unknown');
  assert.equal(parseKitchenCommand(''), 'unknown');
});

test('servings parse and scale', () => {
  const r = parseRecipe('Stew. Serves 4\nIngredients\n2 cups stock\nSteps\nSimmer 30 minutes.');
  assert.equal(r.servings, 4);
  assert.equal(scaleForServings(r, 6), 1.5);
  assert.equal(scaleIngredient(r.ingredients[0], scaleForServings(r, 6)), '3 cups stock');
  assert.equal(parseRecipe(STARTER_RECIPE).servings, null);
});

test('range and unicode-mixed quantities scale for real', () => {
  assert.equal(scaleIngredient(parseIngredient('1-2 cups stock'), 2), '2-4 cups stock');
  assert.equal(scaleIngredient(parseIngredient('1½ cups milk'), 2), '3 cups milk');
  assert.equal(scaleIngredient(parseIngredient('2 cups cream'), 0.5), '1 cup cream');
  assert.equal(scaleIngredient(parseIngredient('0.5 cup honey'), 2), '1 cup honey');
});

test('ground poultry is 165 only, never also 160 ground-meat', () => {
  const temps = safetyTempsFor('cook ground chicken burgers', []);
  assert.deepEqual(temps.map((t) => t.fahrenheit), [165]);
});

test('deadline timer survives throttling and pause/resume', async () => {
  const {KitchenTimer} = await import('../src/workspace/kitchen-runner.js');
  const t = new KitchenTimer(600);
  const t0 = 1_000_000;
  t.start(t0);
  assert.equal(t.remaining(t0 + 61_000), 539);
  t.pause(t0 + 61_000);
  assert.equal(t.remaining(t0 + 999_000), 539);
  t.start(t0 + 999_000);
  assert.equal(t.remaining(t0 + 999_000 + 539_000), 0);
});

test('egg dishes retain an internal-temperature reminder despite unrelated or inadequate pasted numbers', () => {
  for (const step of [
    'Add 160g of milk and stir until silky.',
    'Cook the custard to 150°F.',
    'Heat to 60°C.',
    'Preheat the oven to 160°F.',
    'Chill in a refrigerator at 40°F, then stir.',
    'Cook to 160°F according to the recipe.',
    'Reaches 71.1°C per the recipe.',
  ]) {
    const r = parseRecipe(`Custard
Ingredients
2 eggs
Steps
${step}`);
    const safety = r.claims.find(c => c.kind === 'food-safety');
    assert.equal(safety?.verdict, 'verify with a thermometer', step);
    assert.match(safety!.detail, /160°F \(71\.1°C\).*measured inside the food.*not proof/, step);
  }
  const plain = parseRecipe(`Egg dish
Ingredients
2 eggs
Steps
Mix.`);
  assert.ok(plain.claims.some(c => c.kind === 'food-safety'), 'plural eggs recognised outside custards');
});


test('ground meat guidance does not add a lower generic whole-cut target', () => {
  const ground = parseRecipe(`Ground beef patties
Ingredients
1 lb ground beef
Steps
Roast or fry to 145°F.`);
  const temps = safetyTempsFor(ground.steps.map(s => s.text).join(' '), ground.ingredients);
  assert.deepEqual(temps.map(t => t.fahrenheit), [160]);
  assert.ok(ground.claims.some(c => /160°F/.test(c.detail)));
  assert.ok(!ground.claims.some(c => /cook to 145°F/.test(c.detail)));
  const mixed = parseRecipe(`Mixed
Ingredients
1 lb ground beef
1 pork chop
Steps
Cook both.`);
  const mixedTemps = safetyTempsFor(mixed.steps.map(s => s.text).join(' '), mixed.ingredients);
  assert.deepEqual(mixedTemps.map(t => t.fahrenheit), [160, 145]);
  assert.match(mixedTemps[1].note, /Whole cuts only/);
});

test('ambiguous meat references require category verification, not an inferred lower target', () => {
  const mixed = parseRecipe('Synthetic\nIngredients\nGround poultry\nBeef stock\nSteps\nMix together.');
  assert.deepEqual(safetyTempsFor(mixed.steps.map(s => s.text).join(' '), mixed.ingredients).map(t => t.food),
    ['Poultry (whole, pieces, ground)']);
  assert.ok(mixed.claims.some(c => c.verdict === 'verify meat category'));
  const generic = parseRecipe('Synthetic\nIngredients\nBurger\nSteps\nCheck mixture.');
  assert.equal(safetyTempsFor('', generic.ingredients).length, 0);
  assert.ok(generic.claims.some(c => c.verdict === 'verify meat category'));
  const distinct = parseRecipe('Synthetic\nIngredients\nChicken\nPork chop\nSteps\nCheck both.');
  assert.ok(safetyTempsFor('', distinct.ingredients).some(t => t.food.startsWith('Whole cuts')));
});
