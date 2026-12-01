'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { catalogs } = require('./inspect-bonus-freshness');
const { handler } = require('./client-source-utils');
const recipes = require('./cooking-recipes');
const recipeData = require('./cooking-recipes-data');

const clientFile = process.env.IDLEON_CLIENT_PATH || path.join(__dirname, '../audit/N-installed-nov15.js');
const site = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'world4-data.js'), 'utf8'), site);
const mealCatalog = site.window.WORLD4_CATALOG.MealINFO;

assert.equal(mealCatalog.length, 74);
assert.equal(recipeData.spiceMeals.length, 26);
assert.deepEqual(recipes.possibleMeals([0]), [0]);
assert.deepEqual(recipes.possibleMeals([1, 1, ' ', -1, '1', [], false]), [1, 3]);
assert.deepEqual(recipes.possibleMeals([22, 23, 24, 25]), [63, 66, 70, 71, 72, 73]);
assert.equal(recipes.recipeVariants(72).length, 2);
for (let id = 0; id < mealCatalog.length; id++) {
  assert(recipes.recipeVariants(id).length > 0, `No spice combination for meal ${id}`);
}

const mealLevels = [1, 0, null, 20];
const spiceStock = [0, -1, '12.5'];
const expectedSave = {
  Meals: [JSON.stringify(mealLevels), [], [], JSON.stringify(spiceStock)],
  Cooking: [[0], [3, -1, 1, -1, -1, -1, 0, 0, 10, 0, 500], null, [2]]
};
const before = JSON.stringify(expectedSave);
const result = recipes.saveModel({ data: before });
assert.deepEqual(result.levels.slice(0, 4), mealLevels);
assert.deepEqual(result.stock.slice(0, 4), [0, -1, 12.5, null]);
assert.equal(result.kitchens[0].index, 1);
assert.equal(result.kitchens[0].progress, 500);
assert.equal(result.kitchens[1].progress, null);
assert.deepEqual(result.kitchens[0].spices, [1]);
assert.equal(JSON.stringify(expectedSave), before);
assert.equal(recipes.recipeOdds([1, 3], [], 2, 1), null);
assert.equal(recipes.recipeOdds([], [0], 2, 1), null);
assert.equal(recipes.fireProgress([1, 3], mealCatalog, null).remaining, null);
assert.equal(recipes.fireProgress([1, 3], mealCatalog, 0).level, 0);

if (fs.existsSync(clientFile)) {
  const source = fs.readFileSync(clientFile, 'utf8');
  const lists = catalogs(source).values;
  const nativeRandom = lists.get('RANDOlist');
  assert.deepEqual(nativeRandom[49].map(Number), recipeData.spiceMeals);
  assert.deepEqual(nativeRandom[50].map(Number), recipeData.outcomeOdds);
  assert.equal(JSON.stringify(lists.get('MealINFO')), JSON.stringify(mealCatalog));
  const actor = { _GenINFO: [] };
  const attrs = {
    DNSM: { h: {} },
    CustomLists: { h: { RANDOlist: nativeRandom, MealINFO: lists.get('MealINFO') } },
    PixelHelperActor: Array(22),
    Cooking: [[3, -1, -1, -1, -1, -1, 0, 0, 10, 0, 0]],
    Meals: [Array(74).fill(0)]
  };
  attrs.PixelHelperActor[21] = { behaviors: { getBehavior: () => actor } };
  const context = {
    a: { engine: { getGameAttribute: key => attrs[key] } },
    c: { asNumber: value => Number(value) || 0 },
    n: { __cast: value => value }, Tb: {}, D: { contains: (array, value) => array.includes(value) }, p: {}
  };
  const oracle = vm.runInNewContext(`(${handler(source, '_customBlock_CookingR')})`, context);
  context.p._customBlock_CookingR = oracle;
  function setSpices(spices) {
    attrs.Cooking[0].splice(2, 4, ...Array.from({ length: 4 }, (_, index) => spices[index] ?? -1));
    oracle('PossibleRecipes2', 0, 0);
  }

  let checked = 0;
  function compareSets(selected = [], start = 0) {
    for (let id = start; id < recipeData.spiceMeals.length; id++) {
      const spices = [...selected, id];
      setSpices(spices);
      assert.deepEqual(recipes.possibleMeals(spices), Array.from(actor._GenINFO[69]), `Spices ${spices.join(',')}`);
      checked++;
      if (spices.length < 4) compareSets(spices, id + 1);
    }
  }
  compareSets();
  assert.equal(checked, 17901);
  let fireChecks = 0;
  for (const spices of [[0], [1], [1, 6], [2, 24, 25], [19, 22, 24, 25], [22, 23, 24, 25]]) {
    setSpices(spices);
    const meals = recipes.possibleMeals(spices);
    const base = oracle('CookingFireREQ', 0, 0);
    attrs.Meals[0] = Array.from({ length: 74 }, (_, id) => Number(id % 2 === 1));
    for (const progress of [0, base * .99, base, base * 2.99, base * 3, base * 9, base * 1000000]) {
      attrs.Cooking[0][10] = progress;
      const level = oracle('CookingFireREQlv', 0, 0);
      const actual = recipes.fireProgress(meals, mealCatalog, progress);
      assert.equal(actual.base, base);
      assert.equal(actual.level, level);
      assert.equal(actual.remaining, attrs.DNSM.h.CookinPossibleRecpsDN1 - progress);
      if (level > 0) {
        const nativeLuck = oracle('CookingLUCK', 0, 0);
        const calculated = recipes.recipeOdds(meals, attrs.Meals[0], nativeLuck, level);
        let remaining = 1;
        for (let index = meals.length - 1; index >= 0; index--) {
          const roll = Math.min(1, oracle('CookingNewRecipeOdds', index, 0));
          assert.equal(calculated.get(meals[index]), remaining * roll);
          remaining *= 1 - roll;
        }
        assert(Math.abs([...calculated.values()].reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
      }
      fireChecks++;
    }
  }
  console.log(`Recipes match native outcomes for ${checked} spice combinations and ${fireChecks} fire thresholds and odds cases.`);
} else {
  console.log('Recipes passed the checked-in catalog and save checks. Native comparisons require a local game snapshot.');
}
