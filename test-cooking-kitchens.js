'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { expressionEnd, handler } = require('./client-source-utils');
const Kitchens = require('./cooking-kitchens');

const catalog = [['Egg', 10], ['Turkey', 20]];
const stock = [25.49, -1, 0, 52.1, 31];
const fixture = {
  Cooking: JSON.stringify([
    [2, 0, -1, -1, -1, -1, 10, 30, 4],
    [0],
    [3, -1, 0, 2, -1, -1, 3, 7, 6, 0, 180]
  ]),
  Meals: JSON.stringify([[1, 0], [3, 0], [100, 0], stock]),
  Territory: JSON.stringify([[10, 1, 0, 'CookingSpice2', 850, 'CookingSpice0', 1], [5, 1, 0, 'CookingSpice0', 7], [0, 0, 0, 'Blank', 99]]),
  Gaming: [],
  GemItemsPurchased: []
};
fixture.GemItemsPurchased[120] = 2;
fixture.Gaming[12] = 'nq';
const rate = { speeds: [200, 400], kitchenStats: [
  { index: 0, fireSpeed: 30, mealLuck: 1.31, speedCost: 25.491, fireCost: 10, luckCost: 0.01 },
  { index: 2, fireSpeed: 40, mealLuck: 1.5, speedCost: 30, fireCost: 20, luckCost: 5 }
] };
const original = JSON.stringify(fixture);
const result = Kitchens.model(fixture, catalog, rate, ['Grasslands', 'Jungle', 'Encroaching Forest']);
assert.equal(result.rows.length, 10);
assert.equal(result.open, 2);
assert.equal(result.rows[0].production, 20);
assert.equal(result.rows[0].mealProgress, 3);
assert.equal(result.rows[0].richelin, true);
assert.equal(result.rows[1].coins, 8.2e6);
assert.equal(result.rows[1].speed, null);
assert.equal(result.rows[2].speed, 400, 'A locked slot never shifts rates onto the wrong kitchen');
assert.equal(result.rows[2].recipeProgress, 180);
assert.deepEqual(result.rows[2].ingredientIds, [0, 2]);
assert.deepEqual(result.rows[2].upgrades.map(u => u.spice.id), [4, 5, 6]);
assert.deepEqual(result.rows[0].upgrades.map(u => u.affordable), [false, null, false], 'Purchases use the unrounded cost');
assert.deepEqual(result.spices.slice(0, 3).map(s => s.ready), [24, null, 2550], 'Claims aggregate all reward slots and include both Gaming bonuses');
const missingGaming = Kitchens.model({ Territory: fixture.Territory }, catalog);
assert.equal(missingGaming.spices[0].pending, 8);
assert.equal(missingGaming.spices[0].ready, null);
assert.equal(missingGaming.knownStock, true);
assert.equal(result.spices[1].locked, true);
assert.equal(result.spices[2].quantity, 0);
assert.equal(result.rows[3].status, null);
assert.equal(result.rows[9].coins, 1e17);
assert.equal(JSON.stringify(fixture), original);

const host = {};
Kitchens.render(host, { data: fixture, catalog, selected: rate });
assert.match(host.innerHTML, /Status unknown/);
assert(!host.innerHTML.includes('2 of 10 unlocked'), 'Partial saves must not report a complete unlock count');
assert.match(host.innerHTML, /Spice locked/);
assert.match(host.innerHTML, /popover="auto"/);
Kitchens.render(host, { data: { Cooking: 'oops', Meals: '[[]]' }, catalog, loading: true });
assert.match(host.innerHTML, /Import a save with Cooking data/);
assert.match(host.innerHTML, /Spice balances are missing/);
assert.equal(Kitchens.model({ Cooking: [[null]] }, catalog).rows[0].status, null);
for (let id = 0; id < 26; id++) assert(fs.existsSync(`assets/CookingSpice${id}.png`));

const dailyCooking = [[2, 0, -1, -1, -1, -1, 0, 999, 3], [1, 0, -1, -1, -1, -1, 4, 4, 4], [0],
  [2, 0, -1, -1, -1, -1, 1, 1, 1]];
const dailyRate = { ...rate, dailyKitchenUpgrades: 5 };
const preview = Kitchens.model({ Cooking: dailyCooking }, catalog, dailyRate).daily;
assert.deepEqual(preview.map(({ index, name, level }) => [index, name, level]), [[0, 'Luck', 3], [1, 'Luck', 4], [1, 'Fire', 4]],
  'Daily upgrades cap at three, skip level 0/999, stop after the first locked kitchen and break ties with the later slot');
assert.equal(Kitchens.model({ Cooking: dailyCooking.slice(0, 2) }, catalog, dailyRate).daily, null);
assert.equal(Kitchens.model({ Cooking: [[2, 0]] }, catalog, dailyRate).daily, null);
assert.deepEqual(Kitchens.model({ Cooking: dailyCooking }, catalog, { dailyKitchenUpgrades: 0 }).daily, []);
assert.equal(Kitchens.model({ Cooking: dailyCooking }, catalog, {} ).daily, null);
Kitchens.render(host, { data: { Cooking: dailyCooking }, catalog, selected: dailyRate });
assert.match(host.innerHTML, /Next daily kitchen upgrades[\s\S]*Kitchen 1 · Luck <strong>3 → 4/);

const oracleFile = process.env.IDLEON_CLIENT_PATH || '../audit/N-installed-nov15.js';
if (fs.existsSync(oracleFile) && fs.existsSync('../example json.txt')) {
  const context = { console: { log() {}, warn() {}, error() {} }, structuredClone };
  context.window = context;
  context.self = context;
  vm.createContext(context);
  context.importScripts = (...files) => files.forEach(file => vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file }));
  let posted;
  context.postMessage = value => { posted = structuredClone(value); };
  context.importScripts('cooking-worker.js');

  const raw = JSON.parse(fs.readFileSync('../example json.txt', 'utf8'));
  context.onmessage({ data: raw });
  assert(!posted.error, posted.error);
  const { PrayerMath: M } = context;
  const save = raw.data || raw;
  const { account } = M.parseData(structuredClone(save), raw.charNames, raw.companion, raw.guildData, raw.serverVars || {}, raw.accountCreateTime, raw.tournament);
  const read = value => typeof value === 'string' ? JSON.parse(value) : value;
  const attrs = {
    Cooking: read(save.Cooking), GemItemsPurchased: read(save.GemItemsPurchased),
    DNSM: { h: { AlchVials: { h: { Kcosts: M.getVialsBonusByStat(account.alchemy.vials, 'Kcosts') } } } }
  };
  const native = vm.runInNewContext('(' + handler(fs.readFileSync(oracleFile, 'utf8'), '_customBlock_CookingR') + ')', {
    a: { engine: { getGameAttribute: key => attrs[key] } }, c: { asNumber: Number },
    p: { _customBlock_Labb: () => M.getSigilBonus(account.alchemy.p2w.sigils, 'GARLIC_GLOVE'),
      _customBlock_Breeding: () => Number(account.accountOptions[89] >= 35) },
    q: { _customBlock_MealBonus: stat => M.getMealsBonusByEffectOrStat(account, null, stat) },
    m: { _customBlock_RandomEvent: () => Number(account.accountOptions[184] >= 750) }
  });
  const near = (actual, expected) => assert(Math.abs(actual - expected) <= 1e-10 * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);
  for (const scenario of posted.scenarios) {
    const selected = scenario.values[0];
    assert.equal(selected.kitchenStats.length, 10);
    const kitchenRows = Kitchens.model(save, catalog, selected).rows;
    for (const row of kitchenRows) {
      near(row.mealLuck, native('CookingLUCK', row.index, 0));
      row.upgrades.forEach((upgrade, index) => {
        assert.equal(upgrade.spice.id, native('CookingUpgSpiceCostType', row.index, index));
        near(upgrade.cost, native('CookingUpgSpiceCostQty', row.index, index));
      });
      if (row.index > 0) assert.equal(row.coins, native('CookingNewKitchenCoinCost', row.index, 0));
    }
  }

  const source = fs.readFileSync(oracleFile, 'utf8');
  const dailyStart = source.indexOf('if(.5<p._customBlock_MainframeBonus(106))');
  if (dailyStart >= 0) {
    const dailyEnd = expressionEnd(source, source.indexOf('{', dailyStart));
    for (const dailyKitchenUpgrades of [0, 1, 2, 3, 5]) {
      const before = structuredClone(dailyCooking);
      const after = structuredClone(before);
      const gameAttributes = { h: { Cooking: after } };
      vm.runInNewContext('var i,s,e,r,_,o,d,g,b,f,t,y,w,z;' + source.slice(dailyStart, dailyEnd), {
        a: { engine: { gameAttributes, getGameAttribute: key => gameAttributes.h[key] } }, c: { asNumber: Number },
        p: { _customBlock_MainframeBonus: () => dailyKitchenUpgrades }, D: { contains: (list, value) => list.includes(value) }
      });
      const simulated = Kitchens.model({ Cooking: before }, catalog, { dailyKitchenUpgrades }).daily;
      for (const upgrade of simulated) before[upgrade.index][6 + upgrade.slot] += 1;
      assert.deepEqual(before, after);
    }
    console.log('Sapphire Pyramite next-reset previews match the archived daily loop.');
  }
  console.log('Native kitchen costs, spice IDs, coin unlocks, and recipe luck match the worker for both presets.');
}

console.log('Cooking kitchens: sparse saves, slots, modes, spice claims and costs, assets and immutable inputs pass.');
