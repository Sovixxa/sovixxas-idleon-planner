'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Cooking = require('./cooking');
const { handler } = require('./client-source-utils');

const gamePath = process.env.IDLEON_CLIENT_PATH || '../audit/N-installed-nov15.js';
if (!fs.existsSync(gamePath) && !process.env.IDLEON_CLIENT_PATH) {
  console.log('Skipping native Cooking checks because the local client snapshot is unavailable.');
  process.exit(0);
}

const source = fs.readFileSync(gamePath, 'utf8');
const mathContext = { console, window: {} };
vm.createContext(mathContext);
vm.runInContext(fs.readFileSync('prayer-math-engine.js', 'utf8'), mathContext);
vm.runInContext(fs.readFileSync('world4-data.js', 'utf8'), mathContext);
const { getMealBonusBreakdowns, getMealsBonusByEffectOrStat } = mathContext.PrayerMath;
const catalog = mathContext.window.WORLD4_CATALOG.MealINFO;
const near = (value, expected) => assert(Math.abs(value - expected) <= 1e-10 * Math.max(1, Math.abs(expected)), `${value} ≠ ${expected}`);

const common = { jewel: 35, shiny: 21, summoning: 30, companion: 1.6, set: 18, cloud: 1 };
const masteryPoints = catalog.map((_, index) => [0, 1, 5, 20, 45][index % 5]);
const ribbonRanks = catalog.map((_, index) => [0, 1, 4, 5, 10, 20, 25][index % 7]);
const env = {
  a: { engine: { getGameAttribute: key => { assert.equal(key, 'CookMaster'); return [masteryPoints]; } } },
  c: { asNumber: Number },
  p: { _customBlock_MainframeBonus: () => common.jewel, _customBlock_Breeding: () => common.shiny },
  m: {
    _customBlock_Summoning: (branch, index) => branch === 'WinBonus' && index === 26 ? common.summoning : 0,
    _customBlock_Companions: () => common.companion,
    _customBlock_GetSetBonus: () => common.set,
    _customBlock_Dreamstuff: () => common.cloud,
    _customBlock_Sailing: () => 0,
    _customBlock_Ninja: () => 0,
    _customBlock_Spelunk: () => 0
  },
  q: { _customBlock_JellyOperation: () => 0, _customBlock_MenagerieStuff: () => 0 }
};
const native = name => vm.runInNewContext(`(${handler(source, name)})`, env);
const nativeCooking = native('_customBlock_CookingR');
const nativeMastery = native('_customBlock_Summoning2');
const nativeSummoning = native('_customBlock_Summoning');
const sharedMultiplier = nativeCooking('CookingMealBonusMultioo', 0, 0);

const companions = Array(163).fill(null);
companions[162] = { acquired: true, bonus: common.companion };
const clouds = [];
clouds[73] = { current: -1 };
const account = {
  lab: { jewels: [{ index: 16, active: true, bonus: common.jewel }] },
  breeding: { pets: [[{ passive: 'Bonuses_from_All_Meals', passiveValue: common.shiny }]] },
  summoning: { winnerBonuses: [{ bonus: '<x Meal Bonuses', value: common.summoning }] },
  armorSmithy: { sets: [{ unlocked: true, setName: 'EMPEROR_SET', bonusValue: common.set }] },
  equinox: { challenges: clouds },
  grimoire: { ribbons: [...Array(28).fill(0), ...ribbonRanks] },
  companions: { list: companions },
  cooking: { meals: catalog.map((row, index) => ({
    index, level: index * 2, baseStat: Number(row[2]), stat: row[5], effect: row[3],
    cookingMasteryNode: { level: masteryPoints[index], multi: 1 + masteryPoints[index] / (masteryPoints[index] + 5) }
  })) }
};

const totals = new Map();
const details = getMealBonusBreakdowns(account);
assert.equal(details.length, catalog.length);
for (const row of details) {
  const meal = account.cooking.meals[row.id];
  const actualMastery = nativeMastery('BonusMultiCook', row.id, 0);
  const actualRibbon = nativeSummoning('RibbonBonus', ribbonRanks[row.id], 0);
  const base = meal.level * meal.baseStat;
  const expected = row.stat === 'PxLine' ? base : sharedMultiplier * actualMastery * actualRibbon * base;
  near(row.base, base);
  near(row.bonus, expected);
  assert.equal(row.ribbonRank, ribbonRanks[row.id]);
  assert.equal(row.masteryPoints, masteryPoints[row.id]);
  if (meal.stat === 'PxLine') assert.equal(row.factors, null);
  else {
    near(row.factors.mastery, actualMastery);
    near(row.factors.ribbon, actualRibbon);
    near(row.factors.jewelAndShiny * row.factors.summoning * row.factors.companion, sharedMultiplier);
  }
  totals.set(row.stat, (totals.get(row.stat) ?? 0) + expected);
}
for (const [stat, value] of totals) near(getMealsBonusByEffectOrStat(account, null, stat), value);

for (let tier = 0; tier <= 7; tier++) {
  const sailing = [[], [], [], Array(18).fill(0)];
  sailing[3][17] = tier;
  env.m._customBlock_Sailing = () => tier * 10;
  near(Cooking.decode({ Sailing: sailing }).cap, nativeCooking('CookingMealMaxLVlol', 0, 0));
}
console.log(`Cooking meals match native mastery, ribbons, boosted effects, and all eight artifact cap values across ${catalog.length} meals.`);
